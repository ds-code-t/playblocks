# Step 5ae: the second passes of steps 5r, 5v and 5w

Chat `pass-5ae-1222`, 2026-12-22. This chat built none of what it checks. It proves the lines of steps 5r (the rest of what the pass of 5d found), 5v (a field answers to its own label) and 5w (a check of the past looks in frames) under "Second pass" in `docs/open-items.md`, by running the program as each line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `83d7e516`, on Linux with the installed Chrome (159), Node 22.24, two cores. The main case of findings 1 to 12 was run again at `b2e6631e` (steps 5s, 5x, 5z and 5aa in it) and stands. "Before" is `eb2bddbf`, which holds none of the three steps, built and run beside it. Each put-back was made alone in a scratch copy. The pages are this chat's own, served from this machine on three sites, and pages bundled from the real libraries: Ant Design 5.29 and 6.7, react-select 5.10, Element Plus 2.14, Vuetify 3.13 and 4.4, Material UI 9.6 with its Data Grid 9.20, Angular Material 22.3, AG Grid 37, Kendo's React grid 18.1, Bootstrap 5.3. PrimeReact is step 5af's. "In a test" is the runner on a page, or `pb()` in a project made as `freshProject` makes one; "on a session" is the driver's side of the runner, and `npx playblocks step` where the words of a refusal are asked. Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| **5w** (1) the guards and the six put-backs | hold: each put-back fails one. Three more of this chat's own fail none (small points) |
| (2) what a person saw, and what was out of sight | holds for frames of the page's own site, of another, in each other, in a shadow root, written in place, taken out, and gone on, at once too. Not clean: words that never showed count as seen (finding 2), what shows with no change of the markup is in no log (finding 3), a popup that has shut is forgotten (finding 12). A step sees nothing in some frames in frames (finding 4) |
| (3) a secret typed in a frame | holds: five ways of writing it, in five places: in no file and no picture |
| (4) what it costs | holds |
| **5r** (1) the guards and the six put-backs | hold: each fails one |
| (2) drop-downs of six libraries | Ant Design 5 and 6 right in every line. Vuetify's are not read, the four others each wrong in one or more points (finding 6). A search box with words drawn in it is said to hold them (finding 5) |
| (3) data grids | right with the profile on and off. Included or copied, a grid with a table in a row loses its rows, or itself (finding 10) |
| (4) a project's own types by other names | every kind of line reads the same by either name, in a named profile too. `check` and `grammar.lookup` do not know a named profile's types (finding 11) |
| (5) three pages at once, one closed on the way | holds where a call opens a tab or closes its page. Where one opens a browser, the others go there, and none can switch to its tab (finding 1) |
| **5v** (1) the guards and the three put-backs | hold: each fails one |
| (2) forms made as real sites are | 53 forms and pages. Of 218 names a person may use, 12 find nothing or another field, where before 49 do; other words that name a field: 56, most of them a line's words or the value shown, where before 333. Findings 7 to 9 are what is left |
| (3) a kept test that names a field by a heading or a hint | holds: it says what is called so, and which fields there are |
| (4) 2,000 fields | holds: a find takes 25 to 110 ms, the first on a page up to 430 |

5v's line can be struck once findings 7 to 9 have a step. The other two cannot. Findings 1 to 3 come first: a step that acts in the wrong browser and passes, a check that holds over words nobody saw, and one that holds although somebody saw them. Finding 5 is step 5r's own; all the others are so before the three steps too.

## Findings, most important first

### 1. A line goes to a browser that another call opens beside it

`second` is a page with a Save button, and so is the page Bob opens:

```ts
await Promise.all([
  pb('open the "Bob" Browser, then navigate to "…"', { page }),
  pb('wait for 3 seconds, then click the "Save" Button', { page: second }),
]);
```

Both lines hold, and Bob's page is saved. It is so each time the browser opens before the line is done; most often the line stops, since what it names is not on Bob's page.

The cause: `focusCtx` in `src/steps/run.ts` keeps a line where it is only when the browser in focus is the one the line began in, or one that was passed. A browser another call opens is neither. `src/steps/twopages.e2e.ts` gives three pages to three calls, and none of them opens a browser. My recommendation: a line keeps the browser it began in and moves by its own words alone. Pass 5ac finds the same cause from the other side (steps in the background). Told to step 5y, which holds the file.

A line that is given a page cannot go to a tab it opens: `pb('click the "Tab" Button, then switch to the new Tab', { page })` stops with `switching tabs needs PlayBlocks' test (or usePage)`, in PlayBlocks' test, for its own page too.

### 2. A check of the past counts words nobody saw

`in the last 5 seconds, ensure Text containing "Payment declined" was visible`, on pages that never show it:

| Where the words stand | It should | It does |
| --- | --- | --- |
| `<form>… <p style="display:none">Payment declined</p></form>` | fail | **holds** |
| `<div>Status: ready <span hidden>Payment declined</span></div>` | fail | **holds** |
| `<script>const says = { bad: "Payment declined" }</script>` in the body | fail | **holds** |

`was not visible` fails for each. The same check of now (`is not visible`) is right. The words alone in quotes (`the "Payment declined" Text`) are right too, since the entry's whole text is compared. Forms that keep their messages hidden until they are needed are the rule, so `Text containing "Order saved" was visible` proves nothing there.

The cause: an entry's text is `textContent` (`note` in `src/watch/observer.ts`), which holds the hidden parts and a script's own text. My recommendation: gather the texts whose element shows, by the styles alone, as the entry's own element is asked; no layout is needed for that. Told to step 5ag, which holds the file.

### 3. What shows with no change of the markup is in no log

A person reads each of these for about a second. Then `in the last 4 seconds, ensure the "…" Text was not visible`:

| How it shows | It should | It does |
| --- | --- | --- |
| one animation that fades it in and out again (`0% {opacity: 0} 15%, 85% {opacity: 1} 100% {opacity: 0}`) | fail | **holds** |
| the same by `element.animate(…)` | fail | **holds** |
| `showPopover()` | fail | **holds** |
| `#menu:checked ~ .toast { display: block }` | fail | **holds** |
| a style sheet that a script puts in | fail | **holds** |
| a transition, two animations one after the other, `showModal()`, a class, a text put in for 50 ms | fail | fails |

The same in a frame of either site. A frame that itself shows by `:target` is missed too, with all it says.

The cause: an element is looked at as the markup under it changes, and as an animation ends. At both moments of the first two it is see-through; the others change no markup. My recommendation: at an animation's start, look again when it is half way; listen for `beforetoggle`; and with a style sheet or a box ticked, look at what stood hidden. Told to step 5ag.

### 4. No step sees into a frame in a frame, where each is of another site than the one around it

A shop, the payment's frame in it, the bank's check in that: three sites, as a card payment has them. Or the shop's own page as the third.

| The line, for the innermost frame | The middle frame is of the page's site, or the innermost of the middle one's | Each of another site than the one around it |
| --- | --- | --- |
| `ensure the "Enter the code" Text is visible` | holds | **fails**: it may not be on the page |
| `click the "Pay" Button` in it | clicks | **no Button is called so** |
| `ensure … is not visible` | fails | **holds** |
| a check of the past | right | right |

The cause: `#fromDomSnapshot` in `src/driver-browser/driver.ts` looks for the element that holds a frame in the page's own process alone (`at.cdp === cdp ? … : undefined`) and leaves the frame out where it is not there, with nothing said. DevTools gives the frame a session and answers for it, and Playwright reads it. My recommendation: read the frames from the outside in, each one's holder looked for in the tree of the frame around it; and until then say that a frame was left out, in the failure and in an outline.

### 5. An empty search box is said to hold what is drawn in it

A text box with the role combobox, as every search with suggestions has, empty. `ensure the "Town" Combobox is empty`:

| What the page draws over it | It does |
| --- | --- |
| its floating label | holds |
| a hint (`Type a town`) in an element of its own, whatever its class but `placeholder` | **fails**: is not empty |
| a count at its end (`12 results`) | **fails** |
| a word in front (`in:`) | **fails** |
| the key to press (`Ctrl K`) | **fails**, with a placeholder in the box as well |

Step 5r brings it: before, all hold. Once something is typed, all are right.

The cause: `drawnList` in `src/snapshot/drawnlist.ts` takes any words that stand where the box does for what is chosen. In the libraries it is made for, the box itself is see-through, out of sight, or a few pixels wide. My recommendation, not tried: only such a box has something drawn for it; one a person sees and types in holds what is typed.

### 6. The drop-downs of other libraries

| Library | What is right | What is wrong |
| --- | --- | --- |
| Ant Design 5 and 6 | all 27 lines, in a test and on a session | with the profile pinned off, `select` finds no option, and says that they may be drawn as something else |
| react-select | all else | **a disabled one is not there**: its text box has `visibility: hidden`, and `drawnList` takes that for one taken away |
| Element Plus | `select`, `set`, several chosen, the prompt | **one with Oslo chosen `is empty`**, and is not `"Oslo"`: a listed call, since the chosen words stand in an element called `placeholder` |
| Vuetify 3 and 4 | visible, `select` with something chosen | its value holds its label (`"City\nOslo"`); several have no comma; an empty one, and a search, is two; a disabled one is not disabled; while its list is open there are two of its name; in version 4 an option far down a list of 500 is not reached |
| Material UI | all else | an empty one `is not empty`: it draws a space of no width. While its list is open there are two of its name |
| Angular Material | all else | the prompt counts as its value (`is "Pick a country"`), against the listed call. While its list is open there are two of its name |

- **Two while it is open:** `click the "City" Dropdown`, then any line about `the "City" Dropdown`, stops with `2 elements match`: the open list is called by the same label. In a test on Material UI, Vuetify and Angular Material; on a session on Angular Material alone, though both should find in one way.
- **Element Plus:** the call is worth another look, since `ensure the "City" Dropdown is empty` passes over a chosen city. The same element says `is-transparent` while nothing is chosen, and is called `selected-item` too.
- A step of its own could take the table. Step 5af holds the file now, for PrimeReact.

### 7. Labels in a grid over their fields: the second types into the first

```html
<div style="display: grid; grid-template-columns: 1fr 1fr">
  <span>First name</span> <span>Last name</span>
  <input id="first"> <input id="last">
</div>
```

`enter "Smith" into the "Last name" Textbox` types into First name and passes, in a test and on a session; a second pair of rows does the same. With each row in a box of its own, or in a table, it is right. The cause: in `named` (`src/snapshot/besides.ts`) the pick is the next field in the markup, and where each is drawn is asked only among the fields of that one part. With the field right under the words taken where the next one stands neither on their line nor under them (one line, in a scratch copy) it is right, and all guards pass. Told to step 5af, which holds the file.

### 8. In a line with several fields its words name the first

| The line | What it does |
| --- | --- |
| `click the "The site is fast" Radio`, in a table with the columns Agree, Neutral and Disagree | presses **Agree** |
| `enter "9" into the "Pen" Textbox`, in the row of the pen with a quantity and a price | types the **quantity** |

Both pass. The listed call says that any words of a line name the one field in it; here there are several. My recommendation: they name all of them, so that `the` stops and says how many fit. `the "Neutral" Radio in the Row containing "The site is fast"` is right.

### 9. Words that belong to a field of another type

| The page | The line | It acts on |
| --- | --- | --- |
| a form in a table: Born, a text box, Sex, a list | `enter "F" into the "Sex" Textbox` | **Born** |
| Bootstrap's rows: Town with the hint "Where you live now", then Country, a list | `select "Italy" from the "Where you live now" Dropdown` | **Country** |
| a tool bar: Page, a text box, "of 12", a box that finds | `enter "3" into the "of 12" Textbox` | **the box that finds** |
| filters: Status, a list, a box, "Only mine" | `click the "Status" Checkbox` | the box |

Each is a line with a slip in it, so it matters less than the two above; but none stops. Words right in front of a field with no label of its own, or right behind it, belong to that field whatever its type.

### 10. Of two things of one type, one in the other, the outer is lost

With a profile on by what the page shows, all are found. With the same profile included in the project's own (`includes: ['builtin:kendo']`) or copied:

| The page | It should | It does |
| --- | --- | --- |
| Kendo's grid with a table in a row | 2 Tables | **1, the inner one: the grid itself is gone** |
| a Material UI grid so made | 5 Rows, 9 Cells, 2 Tables | 4, 8 and 1 |
| an AG Grid so made | 5 Rows, 9 Cells, 2 Tables | 4, 8 and 2 |
| a project's own Section (`css: .panel`) in another | 2 Sections | 1, the inner one |

So `the 1st Table contains "Lima"` fails on a grid that shows Lima. The cause: a type found by a query keeps the innermost of its nested matches (`innermost` in `src/snapshot/query.ts`), which only the markup of a profile on by the page is spared. That rule is made for words found in a cell and in its row; a type's own query names things, each a thing of its own.

### 11. A named profile's own types are not known to the tools

`profiles/Shop/shop.selectors.yaml` gives a Dropdown with the other name Chooser and the tag `choosable`. In a test with `profile('Shop')`, `select "B" from the "Size" Chooser` runs. Then:

- `npx playblocks check` calls that line wrong: `"select" needs the tag choosable, which the Chooser type does not carry`.
- `grammar.lookup Chooser --profile Shop` finds nothing, and `grammar.read '…' --profile Shop` refuses it.

The same names in the root profile are known to `check` and `grammar.lookup`. Step 6c-1b takes a profile's types and can take this.

### 12. What a popup showed is forgotten once it shuts

A sign-in window says "Welcome back Ada" and closes itself. The next line is about the page behind, and there `in the last 10 seconds, ensure the "Welcome back Ada" Text was not visible` holds. No line can ask about it from then on. The listed call says that the past is the page's; a popup that the page opened is read by the same person in the same moment. My recommendation: a page's past holds that of the windows it opened, once they are gone. Told to step 5ag.

### 13. Small points

- **Three listeners no guard holds:** with `animationend`, the window's `resize`, or `if (leaving) sendLog()` in `flush` taken out of `src/watch/observer.ts`, every guard of 5w passes.
- **A frame off the window, of no size or clipped counts as on show from the start** (a listed call, so that no alert is passed over). For what stands in it, it does the opposite: a chat that slides in shows words that "appeared" long ago, so `in the last 5 seconds, … was not visible` holds over them.
- **The most doubtful call of 5v:** on a page of 20 paragraphs with one text box in its foot, any paragraph names the box. My recommendation: at most the two texts nearest to it, a label and a unit or a hint.
- **A label cut by a link:** in `<div><input type="checkbox"> I agree to the <a>Terms</a></div>`, `the "I agree to the Terms" Checkbox` finds nothing; `the "I agree to the" Checkbox` does.
- **A label as an app's window draws it:** Windows' Character Map shows `Font :` and calls the list `Font`. `the "Font :" Dropdown` finds nothing now, where before it does.
- **A Cell by its column** is not found in a table that stands in another table's cell, nor where the titles are a table of their own (Kendo; Ant Design with a fixed head; where a person sees two tables there, three are counted).
- **A page closed by code while it is read** fails its own line alone, as it should, and says `reading this page in the page … needs the level page`. It should say that the page has closed.

## Each point, as run

### 5w

- **(1)** The six put-backs, and what fails:

| Put back | Fails |
| --- | --- |
| `again` keeps the first session | `session.test.ts`, `pastframes.e2e.ts`, `feed.e2e.ts` |
| `#docs` gives the page's own document alone | `pastframes.e2e.ts` |
| `seenIn` gives every entry | `onshow.test.ts`, `pastframes.e2e.ts`, `feed.e2e.ts` |
| nothing sent on `beforeunload` and `pagehide` | `pastframes.e2e.ts`, `feed.e2e.ts` |
| `sendLog` does not look at the fields first | `feed.e2e.ts` |
| no `transitionend` heard | `feed.e2e.ts` |

  Of this chat's own, `LEFT_MAX` at 0 fails `feed.test.ts` and `pastframes.e2e.ts`; the three of finding 13 fail nothing.
- **(2)** 447 lines in 34 tests, each text asked both ways: a card field with a message for 0.7 s beside five helper frames hidden in five ways; a bank's check over three sites by forms sent on and `postMessage`; a sign-in popup; a hidden frame that hops over three pages at once, four times; a chat hidden in twelve ways, shut, open for 0.8 s and shut again; frames in frames in five orders of sites, hidden at each depth, shown and left; a frame in a shadow root, shown and hidden; a consent layer from its own site, from another, written in place, by `srcdoc` and into an empty frame, that fades and is taken out; nine ways a page goes on, at once, slowly, by a form, by a link, again, and back; thirteen ways a toast shows and one that never does, in the page and in a frame of either site. The two orders of sites of finding 4 were asked of the log alone.
- **(3)** `ZQ7x-Vault9` typed as a `{{secret:…}}` into a field that writes it as typed, in capitals, in small letters, in groups of four or letter by letter in elements of their own; in a frame of the page's site, of another, in a frame in a frame, in a shadow root and in a sandbox. The frame then says it, tells the shop, which shows it, and goes on, all in one task. Ten of the 25 tests fail on purpose. Of 1,045 files, packed ones opened, none holds it, nor its first four or last five letters; it stands in none of the 48 different pictures, painted over where it would.
- **(4)** In milliseconds, the middle of five, two or three times in turn:

| | Before | After |
| --- | --- | --- |
| 20 frames (`ea5d5f39` and `9b45e30c`, right before and after 5w): a click | 387, 421, 362 | 358, 359, 414 |
| a check of now | 240, 248, 230 | 207, 226, 232 |
| a check of the past | 46, 48, 48 | 57, 65, 66 |
| the page loaded | 259, 278, 287 | 305, 303, 327 |
| the log alone, read | 1 | 49 (the call says 18, on another machine) |
| 3,000 rows (`eb2bddbf`, `83d7e516`): a click | 1036, 994 | 1059, 1051 |
| a check of the past | 28, 26 | 55, 54 |
| the page's own work as 6,000 cells change | 9885, 9440 | 9757, 9726 |

### 5r

- **(1)** `drawnList` gives nothing and `inMainArea` takes the Main Area alone: `drawnlist.e2e.ts` fails. `markup` without the role, and every `boxes` a `marks`: `platforms.test.ts`. `otherNames` gives nothing: `check.test.ts`. `focusCtx` does not ask `passed`: `twopages.e2e.ts`.
- **(2)** 402 cases, half in a test and half on a session, each on a fresh page: one chosen, several, none, one that is searched, a disabled one, one of 500 options, two with the same options; seen, called by the label, its value, `select`, `set`, its options, an option that is not there, the profile pinned off. The two ways differ in the one point of finding 6.
- **(3)** The grids of Material UI, AG Grid and Kendo with their filters, Kendo's with a table in a row, five ways each: on by the page, pinned off, included, copied, and copied with the built-in off. Rows, Cells, Column Headers and Tables are those a person counts in 57 of 60, and a cell by its column in Material UI's and AG Grid's; the three are Kendo's Tables (finding 10).
- **(4)** 63 lines about a Row, a Dropdown and a Section, 35 in the root profile and 28 in a named one, each by the types' own names and by the others: the answers are the same by either name.
- **(5)** Three pages at once, four times with a tab opened and eight with a browser (finding 1); a page that shuts itself in the middle of its line and at its end; fourteen pages of 1,500 buttons closed by code 20 to 605 ms into a read: no other line and no test fails for it.

### 5v

- **(1)** `labelled` says no: `besides.test.ts` and `ownlabel.e2e.ts` fail. `nearest` says yes to all, and `columnTitle` gives nothing: `ownlabel.e2e.ts`.
- **(2)** Each form's fields asked by what a person would call them, and every other text on the page asked of every type of field there. Forms by hand: Bootstrap's rows, input groups and floating labels, switches in lines, in a grid and with a hint, a sign-up form, an editable grid, two carts, a form in a table, answers in a table, a log-in, a card, filters, a tool bar, a mail, a tree of boxes, WordPress's settings, a page with only a search box, and others. The libraries' own: Material UI (a form, its drop-downs), Ant Design 5 and 6, react-select. The doubtful ones of these were then acted on, in a test and on a session, which agree. In five recorded windows of Windows apps each control is called by its own name and by no other text (before, the check box of one by six others), but for the drawn colon of finding 13.
- **(3)** `no Textbox is called "Billing"`, `a heading is called "Billing" there`, `Did you mean the "Billing" Heading?`; for a hint, `the page has 2 ("Street", "Town")`. On a session the same is told as the cause.
- **(4)** Six pages of 2,000 fields (labelled, plain words in boxes and in one box, a grid of 200 by 10, boxes with words behind, words that stand there 200 times), each about as fast as before.
