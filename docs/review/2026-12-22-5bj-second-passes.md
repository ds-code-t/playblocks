# Step 5bj: the second passes of steps 5ar, 5ap, 5au, 5az, 5bf and 5bg

Each part is of one step. The findings are numbered through, so one number names one finding on this page.

**What comes first, over all six:** 2, a secret in clear (step 5bl's); 13 and 1, checks that always pass; 25 and 7, a press in a thing the line did not name, that passes; 17, a repeat that a test leaves out; 10 and 11, a drop-down left other than the line says; 9, no title names a cell on three real grids. 5az's line can be struck once 17 is mended and one put-back has a guard, 5ap's once 9 is mended and two have; the others wait for what their part says.

## Step 5ar

Chat `pass-5bj-1222`, 2026-12-22. This chat built none of what it checks. It proves the line of step 5ar (the rest of what pass 5ab found: signs, cut names, a reference with nothing in it, secrets a page says again) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `3fd4a1da`, on Linux with the installed Chrome (159), Node 22.24, two cores. The main case of findings 1, 2, 3, 4 and 6 was run again at `e9fceafe` (steps 5au and 5bf in it) and stands. "Older" means that step 5ar did not bring it. Each put-back was made alone in a scratch copy. The pages are this chat's own, the components of five real libraries, and 14 real pages (those Mozilla's Readability keeps for its tests, without their scripts and style sheets). Nothing ran on Windows.

### The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the nine put-backs | hold: each fails a guard, for the reason the line gives |
| (2) signs on five libraries, light and dark, at 1, 1.25, 1.5 and 2 | a sign that stands still and has a shape PlayBlocks knows rings, live and after the run, and nothing rings on tables, count badges and buttons but what the calls name. **Not clean: a toast that fades in and a large sign on a dense screen ring nothing after the run (finding 5), and Ant Design's warning never does** |
| what the scan of 50 pictures costs | 1.2 to 2.3 s with each picture looked through whole, half of it to unpack them; 7.3 s at a density of 2. It may take 2 s, and says what it did not reach. A run asks only what changed, which is far less |
| (3) names on 17 pages | each of 147 cut names is marked, and an action refused by one gives the whole, which works for 130. **Not clean: a check never gives it, and a check that something is gone holds (finding 6)** |
| a marked guess is no name a step takes | holds: 171 of 185 are refused, and 14 are the real name of a neighbour, which is what the step finds |
| (4) `{{name}}` with 18 kinds of thing in it, in 64 wordings | holds: a page and a session give one answer in some 1,500 runs, but for a check of the past, which a session refuses. **What the answer says is not always so (findings 1, 4 and 7)** |
| (5) ten real input masks | holds for a text, a list of marked groups, the title, the console and a request, and the value typed after it is told as it is. **Not clean: an attribute, and groups in cells (finding 2)** |

The line cannot be struck yet. **To fix first: 2, a secret in clear, with a mend of a few lines that was tried; and 1, a check that always passes, which step 5ar brought.** Findings 3, 4 and 7 are older, and in each a step passes having done nothing, a part, or something else than it says.

### Findings, most important first

### 1. `{{d}} does not exist` holds while the thing stands on the page

```ts
await pb('ensure the "Saving" Dialog is visible as "d"');
await pb('click the "Hide" Button');
await pb('ensure {{d}} does not exist');               // passes
await pb('ensure the "Saving" Dialog is visible');     // passes too
```

A name given with `as` is its line's alone, so by the third line `{{d}}` holds nothing, and what holds nothing does not exist. The test can never fail there.

| | In a test | On a live session, where a name stays |
| --- | --- | --- |
| `ensure {{d}} does not exist`, the dialog open | **passes** | fails, rightly |
| `if {{d}} does not exist, click the "OK" Button` | **clicks** | does not |
| `ensure {{d}} is not visible` | stops: `{{d}} found nothing` | fails, rightly |
| `ensure {{eror}} does not exist`, a name misspelt | **passes** | **passes** |

So an agent that tries the line on a session sees it work, and writes a test that checks nothing. `check` and `hints` say nothing of the file. Before step 5ar the line failed each time, which was wrong too, but was seen. The step's first call chose this and marks it as its most doubtful.

My recommendation: `does not exist` of a name that nothing was ever saved as stops, as `is not visible` does, and says that a name given with `as` is its line's alone (`save the "Saving" Dialog as "d"` keeps it). `if {{x}} exists` may ask of any name, and a part that is not there (`{{orders[0].paid}}`) does not exist, as today. And the save check names a reference that no line of its file saves. Not tried.

### 2. A secret that a page says again in an attribute, or in cells, stays in clear

The key `tr4vq9zk2mw7` is typed into an ordinary field, and the page says it again in groups:

| Where the page says it | What is left |
| --- | --- |
| `<p title="TR4V Q9ZK 2MW7">`, and a `data-…` attribute (an `aria-label` is read as a text, and is masked) | **in clear in the kept pages** (`frames/`). With Cleave, IMask and Inputmask too, where the field groups it with `-` and the attribute with a space |
| `<td>TR4V</td>`, each cell on a line of its own in the markup | **in clear in the kept pages and in the picture**; at `e9fceafe` in `log.jsonl`, `record.json` and `screen.jsonl` as well |
| the other 20 ways: a text, marked groups, lines, the console, the title, a request and its answer, an error, a frame, a shadow root open and closed, the address, an option, a drawing, a toast … | masked, and covered in the picture |

The cause is one line, in `maskedFile` in `src/steps/frames.ts`. It asks `pageSays` of the markup with its tags taken out: the attributes go with the tags, and the line break with its indent between two cells is more than the three signs that `APART` in `src/template/typed.ts` allows.

Tried in a scratch copy: the attributes' values are asked as texts of their own, and a run of white space counts as one. Then no file and no picture holds the key, and `saidagain.e2e.ts` passes. The guard wants both cases, with the pictures looked at.

### 3. `enter` types nothing into a field whose mask always shows, and passes (older)

IMask with `lazy: false`, which shows `____ ____ ____ ____` in the empty field:

| The line | What the field holds after it |
| --- | --- |
| `enter "4539148803436467" into the "Key" Textbox` | **`____ ____ ____ ____`, and the step passes**, in a test and on a session |
| `set the "Key" Textbox to "…"`, `paste "…" into …` | `4539 1488 0343 6467` |
| a click and the keys by plain Playwright | the same, right |

A card, a key and a code are alike. `enter` presses End before it types, and past the end of such a mask there is no room, so the script drops each key. A click alone leaves the caret where the mask wants it. Cleave, Inputmask and react-number-format take the text.

My recommendation: a text that leaves the field as it was fails the step, and says that the field took none of it; and End is pressed only where the field held something a person wrote. Not tried.

### 4. A loop over what a line saved goes through the last alone, and passes (older)

On four rows:

| After `save every Row as "rows"` | Rows it works |
| --- | --- |
| `for {{rows}} as "r", click the "Pick" Button in {{r}}` | **the 4th alone** |
| `for all of {{rows}} as "r", …` | **the 4th alone** |
| `for {{$all(rows)}} as "r", …` | all four |

That `{{rows}}` is the last of what was saved is written in the guide, and right where one value is asked for. But step 5ar's call says that `for {{orders}}:` goes through a saved list item by item, and the usual way to have a list is to save it by a line. `for all of` says all in so many words. My recommendation: where a loop goes over a name, it goes over all that was saved under it, as `$all` gives it; a list kept whole, or from a data file, is as today.

### 5. After the run, a toast that fades in and a large sign ring nothing

| | Live, in a whenever line | After the run |
| --- | --- | --- |
| Material UI's toast, dark; Fluent's toast, dark | rings | **nothing**, and the failed test's last picture shows the sign in full |
| at a density of 1.5: Ant Design's Result (error and warning), Fluent's error bar | rings | **nothing**, the same |

The bell takes its picture as the toast comes, with the sign at a tenth of its colour. The next one differs so little that only a few cells of it count as changed, or it is not taken at all; and only what changed is looked through. On a dense screen the bell's pictures are in the screen's dots, and a live look is in CSS pixels: a sign of 72 pixels is over the 96 dots that `SIDE` in `src/records/signs.ts` allows, and Fluent's error sign, a diamond, passes for an octagon only where it is small. Which toast is missed hangs on the moment: at 1.5 both ring.

Tried in a scratch copy (`src/records/evidence.ts`): the pictures of a failed test that the bell did not take, its last above all, are looked through whole. Then both toasts ring, and the tables, buttons and count badges stay quiet. It costs one picture more.

Signs of a warning or an error that ring nothing, live or after, and that the step's calls do not name:

- **Ant Design's warning, in five of its six places** (the alert, the message, the notice, the dialog, a field): a yellow circle with an exclamation mark. Carbon's plain warning is the same. A red one is known; a yellow one is not looked for.
- **Fluent's dark warning,** an orange sign on a dark orange bar: the bar has colour enough to hang together with the sign. At 1 its dark error bar and field are missed too.
- **Fluent's sign beside a field with a warning,** 12 pixels large.

The calls do name a white sign on a red banner. It is worth knowing how common that is: Material UI's own way to draw a toast (`variant="filled"`) rings nothing in any size or theme.

What rings with nothing wrong is a cross in a red circle, as the calls say: Ant Design's `Cancel order` button, and the cross of each red chip of Material UI's.

### 6. A cut name: only an action says the whole one

`snap` shows `link "Trains in the north stand still for a third day as the snow keeps falling, and r…"`. With that name:

| The line | What it says |
| --- | --- |
| `click`, `hover over`, `enter`, `get`, `save`, a place in front | the whole name, and with it the line works |
| `ensure the "…" Link is visible`, `exists`, `contains "snow"`, `is empty`, `wait for …`, `for every …`, `in the Row containing "…"` | **`it may not be on the page`**, or that nothing matches the description yet: 462 of 462, in a test and on a session |
| `ensure the "…" Link does not exist`, `is not visible`, `no "…" Link is visible`, `if the "…" Link is visible, …` | **holds, with the link there** |

A check is what an agent writes from an outline, and the last row is what it writes for a thing it just deleted. My recommendation: every refusal by a name goes through the one place that knows of it (`goesOn` in `src/snapshot/query.ts`); and a check of absence by a name that ends with `…` stops where the page has the whole one.

And the whole one is not always whole: a page is read with 200 letters of each name, so of a longer one the refusal gives the first 200 with no mark, and the step refuses that as `an aria-label or another hidden name`. The call says up to 500 letters.

### 7. A row named by its place, once gone, is the next row (older, and so with step 5bg in)

Four rows; `save the last Row as "x"`, and that row is taken away. At `a18e68c2`:

| The line | What it does |
| --- | --- |
| `click {{x}}`, `click the 1st "Pick" Button in {{x}}`, `in {{x}}, …`, `for {{x}}, …` | **presses in the third row, and passes** |
| `ensure {{x}} is visible`, and `ensure {{x}} does not exist` | **both hold** |
| the same with `save the Row containing "Dee" as "x"` | right: `{{x}} is found neither by its identity nor by its description` |

What is not found by its identity is looked for by the words that named it, and `the last Row` fits whichever is last now. My recommendation: words that say only a place in an order (`the last`, `the 4th`) find nothing again; the row's own words or its keys do. Then the first two lines of the table stop as the third does. Not tried.

### 8. Small points

- **A place in `{{x}}` that is a value:** `in {{x}}, click the "Pick" Button` says `a value cannot be acted on`. `click the "Pick" Button in {{x}}` looks for an `Element "["a","b"]"`, and so `ensure no "Pick" Button in {{x}} is visible` holds for a list, a map and an empty text.
- **An empty text names everything:** `wait for {{x}}` passes at once, and `click {{x}}` finds ten.
- **Of a name nobody saved, `is empty`, `equals ""`, `is not "Zed"` and `does not contain "Zed"` hold** (older; the last two are with step 5az).
- **`for {{x}}` runs once for a text, an empty text, `false` and a map,** where `for "Save"` is refused since a text is nothing to go through.
- **A field that drops letters of the secret** (a mask of digits alone, given an IBAN with a bank's letters in it): what the page says of it with other signs between is told in clear, in the log too. The field's own way is masked.
- **The whole name of a Cell under a heading** is offered by the refusal, and the step refuses it, since such a cell is called by its column. The refusal could say so.

### What was run

- (1) `emptied` put back fails `saidagain.e2e.ts` alone; `fieldsecret.e2e.ts` passes with it.
- (2) Material UI 5, Ant Design 5, Bootstrap 5, Carbon and Fluent 9, bundled from their packages: 56 states with something wrong and 14 pages with nothing, in two themes at four densities. The three over 1 by Chrome's own scale factor, since pictures of an emulated one are in CSS pixels. Then 21 of them and a clean page of each as tests that fail, at 1 and at 1.5, with a whenever line for each signal; and the signal beside every picture the run kept. The scan is timed over 50 pictures of 900 by 620 with no sign in them, since it stops at the first.
- (3) Three pages of this chat's own (names of 78 to 140 letters, two alike in their first 80, emoji across the cut, the page's own `…`, tickets, products) and 14 real ones: `snap` and `glance`, then each name in an action and in a check, with its dots and without. 89 cut names with a quote or a reference in them were not tried.
- (4) Nothing, null, an empty text, an empty list, `false`, 0, a text, a list, a map, an element, one named of several, one that is gone, saved ones, a list of saved ones, and one kept in another browser that is open, closed, or shows another page. The last three in a test alone, since a live session has one browser.
- (5) Cleave, IMask, Inputmask and react-number-format: cards, licence keys and an IBAN, said again in six ways, passing and failing, then cleared and typed over; and 22 ways of saying a key typed into a field with no mask. IMask's by `set`, for finding 3. Two of the IBAN masks were of digits alone by this chat's mistake, which is where the point on dropped letters comes from. Each file was searched for the letters and digits alone, whatever stands between them, with the tags in and out; the pictures of the 22 ways were looked at. A run in which the secret was never set gave a clean answer too, and was thrown away: such a search wants a check that the secret was typed.

## Step 5ap

Chat `pass-5bj2-1222`, 2026-12-22, which built none of what it checks here and below. The tree under test is main at `786fcec8`, on the same machine: Linux, the installed Chrome (159), Node 22.24, two cores. "Older" means that the step did not bring it: the same line did so on the commit before the step.

| Point of the line | Result |
| --- | --- |
| (1) the guards and the thirteen put-backs | the guards pass, and eleven put-backs fail one, for the reason the line gives. **Two are not noticed:** `opened` in `src/snapshot/drawnlist.ts` that gives nothing, and `over` in `src/steps/seen.ts` that is the first option |
| (2) the drop-downs of seven libraries, 15 cases each, in a test and on a session | seen, one each, with what is chosen, an option of 500 found downwards and upwards. **Not clean: finding 10 (a chosen option chosen again is taken away), 11 (`set` types where it is to choose), and small points on PrimeReact and Element Plus with a list open** |
| (3) three sites, five frames deep, one back on the shop's own, one hidden and shown, one that goes on to another site | holds: 109 lines, all as they should; a secret typed at three depths is in no file, and each picture covers it and the words that repeat it |
| (4) pages that fade all the time | holds: over 10 s and 12 lines a clock, a pulse, a carousel and a spinner cost 12 to 17 reads with the fades counted, and 12 to 17 without |
| (5) eight grids of five libraries, each profile unset, on, off, included and copied | Rows, Cells, Column Headers and Tables are those a person counts, the same in all five, but for the open item. **A cell by its column is not found on four of the eight (finding 9)** |
| (6) types found by a piece of a class | holds: each says `innermost` but the Card, whose rule asks for the end of a class (`-card`), which no part of a card has |

The line can be struck once finding 9 is mended (step 5bm holds the file, and was told) and the two put-backs have a guard.

### 9. Where the head stays, no title names a cell on today's Ant Design, on Kendo with a row opened, nor on DataTables

The call says that titles in a table of their own are over the table with the rows (Ant Design with a fixed head, Kendo). On the real ones:

| The grid | `the "Qty" Cell` |
| --- | --- |
| Kendo, no row opened | finds the five |
| Kendo with one row opened, which has a grid in it | **none** |
| Ant Design 5.29 with a height (`scroll.y`) | **none** |
| DataTables 3 with a height (`scrollY`) | **none** |

So `ensure no "Qty" Cell exists` holds over five of them. `rowsOf` in `src/snapshot/columns.ts` takes the table beside the titles only where no title stands anywhere in it. Ant Design keeps a hidden row of `<th>` there, to measure the columns by; Kendo's opened row brings the titles of its own grid; DataTables keeps the whole head there once more, drawn at no height.

Tried in a scratch copy: asked of the table's own cells, and of none that is `aria-hidden`, all lines hold on the first two. DataTables needs the look too: titles nobody sees are no titles. Not tried.

### 10. Choosing an option that is chosen already takes it away, and passes (older)

In a drop-down that takes several, with `Red` and `Blue` chosen:

| The line | The browser's own list | Six of the seven libraries (react-select: see below) |
| --- | --- | --- |
| `select "Blue" from the "Tags" Dropdown` | `Blue` | **`Red`: Blue is gone, and the step passes** |
| `select "Green" and "Blue" from …` | both | **`Red`, `Green`** |
| `set the "Tags" Dropdown to "Green"` | `Green` | **`Red`, `Blue`, `Green`, and the step passes** |

`select` presses the option, whatever it says of itself (`chooseShown` in `src/steps/choose.ts`), and there a press on a chosen one lets it go. react-select takes a chosen one off its list, so there `select "Blue"` fails with `the list has no option "Blue"`, though Blue is chosen. So a test that is run twice on one page, or a page that remembers the last choice, turns the choice round.

My recommendation: an option that says it is chosen (`aria-selected`, a tick) is not pressed by `select`, and what the drop-down holds counts where the list leaves it out. `set` brings it to the value, as its definition says: it lets go of the others. Whether `select` on the browser's own list should let the others go, as it does now, is the same question the other way round. Not tried.

### 11. `set` types into a drop-down that can be typed in, chooses nothing, and passes (older)

| After `set the "Country" Dropdown to "Sweden"` | The box shows | The app holds |
| --- | --- | --- |
| Ant Design, react-select, PrimeReact, Element Plus | Sweden | Sweden |
| Material UI's Autocomplete | Sweden | **nothing: Norway is gone** |
| Angular Material's autocomplete | Sweden | **Norway** |
| Vuetify's, once something was chosen from it | Sweden | **nothing** |

`ensure the "Country" Dropdown is "Sweden"` holds after it each time, and so does the pair of lines with `"Narnia"`, which is on no list. A call of an earlier step says that `set` chooses from such a drop-down, and that typing in it is `enter` into the Combobox. `set` goes by whether the box takes typing (`src/steps/fields.ts`), and all of these do.

The other way round, `set the "City" Dropdown to "Kent"` on Vuetify's plain drop-down with nothing chosen runs out of time (`locator.click: Timeout`), where `select "Kent" from …` works: while it is empty its text box stands in full sight, so it counts as one that is typed in.

My recommendation: `set` on what is a Dropdown opens it and chooses, whatever its box takes; only one whose list may be left aside (a `<datalist>`, or a list that does not have the value and lets it stand) keeps what was typed. Not tried.

### 12. Small points

- **PrimeReact, with its list open:** the list is a second Dropdown (`ensure exactly 6 Dropdowns are visible` counts 7), and `the "Fruit" Dropdown's options` "cannot be told", with all three on the screen. Its several-choice one is right. The call says that a drop-down is one, open or shut.
- **Element Plus, with its list open:** the drop-down holds nothing, though its box says `Kiwi`: it draws the chosen word faint meanwhile, which counts as a prompt. So `is "Kiwi"` fails and `is empty` holds until the list is shut.
- **One that is switched off:** `select "Pro" from the "Plan" Dropdown` waits its whole time in a test, and says `locator.click: Timeout 5000ms exceeded` or `the list has no option "Pro"`; a session waits as long, and says that it is disabled.
- **A cell over all columns is under each title:** a row opened under Ant Design's or Kendo's rows counts as a sixth `"Qty" Cell`, and `every "Price" Cell contains "."` asks it too (older, in any table).

### What was run

- (2) Material UI 9, Ant Design 5.29, react-select 5, PrimeReact 10, Element Plus 2, Vuetify 3 and Angular Material 22, bundled from their packages, each with an empty one with a prompt, a chosen one, one with a search, one for several, one switched off and one with 500 options; what the app holds was asked of its own state after each case.
- (4) The reads are Chrome's own (`DOMSnapshot.captureSnapshot`), counted from Playwright's protocol log.
- (5) The grids are Material UI's DataGrid and Table with a head that stays, AG Grid 37 with a column that stays, Ant Design's Table plain, with a height, and with a table in a row, KendoReact's Grid 18 without and with one, and DataTables 3 with a height.

## Step 5au

| Point of the line | Result |
| --- | --- |
| (1) the guards and the eleven put-backs | hold: each fails a guard, for the reason the line gives |
| (2) eight drawings of a checkbox in five places, with a link in the label and without, on a page and on a session | each of the 156 tried is seen, pressed once and never on the link, one Checkbox and not two. **Under a spinner's veil or a dimmed page one drawing of the eight stays visible (finding 16)** |
| (3) twelve random pages of texts with words a style draws, 480 questions | what is drawn is found with the text's own words, without them and alone. **Not clean: where nobody sees the drawn words they count as seen (finding 14).** In the past, all right after nine kinds of change: an attribute, a class of a parent, a sheet put in or switched off, a rule, a variable, a width, a box ticked, a shadow root |
| (4) every claim of the grammar with a time after it | 59 read as with the time in front, 107 of 109 are refused with `is` (the two others are in the past already), and none of 132 actions takes one. **Not clean: a claim with an adverb loses its past (finding 13), and one that ends with a place takes no time (finding 16)** |
| (5) three clones that start under one name at the same moment, six times | holds: one wrote each time, and the other two were told to take a name of their own |

The line cannot be struck yet. **To fix first: 13, a check that always passes.**

### 13. With an adverb, a check of the past asks how the page stands now

A section said `Saving` and says `Saved` now:

| The line | Its answer |
| --- | --- |
| `ensure the "S" Section contained "Saving" in the last 1 minute` | holds, rightly |
| `ensure the "S" Section loosely contained "saving" in the last 1 minute` | **fails: it holds for 0 of 1** |
| `ensure the "S" Section did not contain "Saving" in the last 1 minute` | fails, rightly: no, it did |
| `ensure the "S" Section did not loosely contain "saving" in the last 1 minute` | **holds** |
| `ensure the "S" Section text was not loosely "SAVING" in the last 1 minute` | **holds** |

The same with every adverb (`precisely contained "Saving"` fails), and with the time in front. The reading has the past and the time; the plan made of it has neither where an adverb stands with the word (`assertOf0` in `src/steps/bind.ts`), so the check is one of now. With the time in front it is older. With the time after, the line was not read before step 5au; it is now, and its time is left out, which is what the step's own call says must not happen. My recommendation: the past is kept for a comparison with an adverb too, or such a line is refused as it is read.

### 14. Words a style draws count as seen where nobody sees them

The step finds what `::before` and `::after` draw, and leaves out what is transparent as a whole, hidden, or of no size of letter. The other ways a page keeps words out of sight it does not ask of them:

| How the words are kept out of sight | Drawn by a style | The same words in an element |
| --- | --- | --- |
| `opacity: 0`, `visibility: hidden`, `font-size: 0`, `display: none` | not visible | not visible |
| `transform: scale(0)`, as a tooltip that grows when the mouse is over it | **visible** | not visible |
| far off to the left, below the screen (`position: fixed`), cut away (`clip`, `clip-path`), a box of no height | **visible** | not visible |
| white on white, letters of one pixel | **visible** | not visible |

So `ensure the "Delete this row" Text is visible` holds over a tooltip that nobody opened, `is not visible` fails, and a check of the past says the same. Before step 5au no drawn word was found at all, so none of these held. Words in no colour (`color: transparent`) count as seen in both, which is step 5bb's.

My recommendation: a drawn word is asked where its box is, as an element is; where the read cannot tell its box (`scale`, `clip` and a place far off are in its style), it is not seen. Not tried.

### 15. The words of a field's label are two Texts (older)

On `<label for="a">City</label><input id="a" value="Bath">`, and with a checkbox, a radio button or a list in place of the text box:

| The line | Its answer |
| --- | --- |
| `ensure the "City" Text is visible`, `click the "City" Text` | **`2 elements match Text "City"`** |
| `ensure exactly 1 "City" Text is visible` | **fails: 2 of 2** |
| `get the 2nd "City" Text` | `Bath`: the second is the field |

The field is called by its label, so it counts as a Text of that name. With the label round the field there is one. A person reads the word once, and this is most forms there are. My recommendation: a Text is called by the words it shows itself, never by those that name it from elsewhere. Not tried.

### 16. Small points

- **A drawing beside its input, the label somewhere else** (`<span><input><span onclick=…></span></span><label for=…>`): under a white veil over the whole page or a page dimmed by half, the checkbox is still visible, where a bare one and the other seven drawings are not. `faceOver` in `src/snapshot/faces.ts` takes the state of the drawing, which has no words to be dimmed, where no label holds it. A press on it fails and says that it lands on the sheet.
- **`ensure the Row was visible in the Table in the last 5 seconds` is refused** (`"in" cannot stand here`), as with `existed`: after a place the time finds no room. In front it reads.
- **Words moved out of their box by `text-indent: -999px`,** the old way to put a picture in place of a text, count as seen, drawn or not (older).

### What was run

- (2) The input in sight under a sibling that takes the press or lets it through, a `::before` of its label, of the words beside it, or of a label elsewhere, a picture, a track with a knob, and a drawing with its own press beside the label; plain, in a card with a border, scrolled, in a frame and in a web component. Pressed, then set back by `set … to "off"`; the page noted each change and each press on the link. Then a veil with a spinner, a cookie banner over the whole page, and a page dimmed behind a dialog.
- (4) The claims are the examples the grammar is proved with, put in the past, their plans compared but for the group a time in front makes. A comparison in the plain present has no past where English writes it with `was` (`equals`).

## Step 5az

| Point of the line | Result |
| --- | --- |
| (1) the guards and the ten put-backs | the guards pass, and nine put-backs fail one, for the reason the line gives. **`noteMouse` that never lets go of the mouse is not noticed,** in two ways of writing it |
| (2) eleven comparing words, each with `not`, against a value that is there, that is not, that comes late, on either side, by `ensure` and in an `if`; `between` with a value at either end; against another browser, by `ensure` and `pb.test` | holds: none of 306 went the wrong way, and each says which thing is not there. **Not clean: a list joined by `and` (finding 18)** |
| eight ways to compare (seven adverbs and none) between two values of a page, 13 pairs, eight words | holds: each of the 1,118 that read answers as the same letters written in the line do |
| (3) words, a picture, a blank screen, the console and a request, with `where` and without, seen in another tab and another browser, over lines through two and three pages | 52 of 54 fire once, on the page that shows it, and what the trigger presses is pressed there. **The two others: the console of a tab the test opened itself (finding 19).** PlayBlocks' own cost was not tried |
| (4) 24 lines of many shapes in the log view, and those with gestures, loops and places on a session | each phrase shows what it did. **Not clean: a repeat inside a gesture is not done in a test (finding 17),** and a small point |

The line can be struck once 17 is mended and `noteMouse` has a guard; 18 and 19 are older and narrow.

### 17. In a test, a phrase that says how often is done once inside a gesture, and passes (older)

| The line | A session presses | A test presses |
| --- | --- | --- |
| `click the "B" Button -> click the "C" Button 2 times` | B C C | **B C** |
| `click the "A" Button 2 times -> click the "B" Button` | A A B | **A B** |
| `click the "A" Button -> scroll down 3 times` | A and three turns | **A and one turn** |
| `2 times, click the "B" Button -> click the "C" Button` | B C B C | B C B C |

So an agent tries the line on a session, sees it work, and the test it writes does something else and passes. The log view shows each phrase done once, which is what happened. My recommendation: a gesture does each of its phrases as often as it says, on both sides.

And a phrase that is no action in a gesture (`click the "A" Button -> log "x" -> …`) is refused by a test as it runs, and done by a session.

### 18. In a list joined by `and`, a thing that is not there is left out, and the check holds (older)

| The line, where the cell says `Pears and plums` and no Cell is called `Nope` | Its answer |
| --- | --- |
| `ensure the 3rd Cell text contains ("Pears" and "zzz")` | fails, rightly |
| `ensure the 3rd Cell text contains (the 1st Cell text and the "Nope" Cell text)` | **holds** |
| `ensure the "Code" Textbox value equals (… and the "Nope" Cell text)`, `is less than (… and …)` | **hold** |
| `ensure the 3rd Cell contains (the 1st Cell text and the "Nope" Cell text)`, of the thing and not of its text | fails, and says which is not there |

The step's first call says that a comparison with a value of a thing that is not there does not hold. `wants` in `src/lexicon/evaluate.ts` puts the values of all the list's things together and hears that one gave none; what it hears counts only where the comparison did not hold. My recommendation: joined by `and`, one that is not there decides.

### 19. What a page logs at its first press is lost in a tab the test opened itself (older)

After `const t = await page.context().newPage(); await t.goto(…)`:

| The first line that names the tab | Heard |
| --- | --- |
| `click the "Log" Button in the 2nd Tab` (`console.log`), a press that throws, one that logs an error | **nothing: no whenever line fires, and neither `log.jsonl` nor the signals after the run have it** |
| the same as a second press there, 50 ms later, after `switch to the 2nd Tab`, or as `in the 2nd Tab, click …` | heard |
| a popup the page opened, a browser a line opened or was given | heard |

It seems that the page is listened to only once a phrase has been there. An error nobody caught at that press is in no report. My recommendation: a phrase that goes to another page listens there before it acts, as a context in front of the line does.

### 20. Small points

- **A check of one thing or another shows as failed in the log view** (`ensure the "Z" Button is visible, or the "A" Button is visible`, which passes by the second): red, with ×2 (older).
- **In a filter nothing says which thing is not there:** `ensure exactly 2 Rows that do not contain the "Nope" Cell text exist` says that no Row was found, and `ensure no Row that contains the "Nope" Cell text exists` holds, as with a misspelt name.
- **`in the 2nd Row, if it contains "Bo", …` takes the no in a test and says nothing,** where a session says that `it` has nothing to refer to (older; near step 6b-5's small point on `it`).
- **`is between the 2nd Cell number in the "Alice" Browser and 50` does not read,** and neither does a place after the second end.

## Step 5bf

| Point of the line | Result |
| --- | --- |
| (1) the guards and the eleven put-backs | hold: each fails a guard, for the reason the line gives |
| (2) five keys (a word, several words, signs, a token of 58 letters, groups of digits), known from the first line or only at the end, in eight kinds of test, plain and `dense`: 160 tests, 4,754 files in the plain half alone; and seven live sessions, 27 replies each | known from the first line: in no file and no reply, but for a property's name (finding 21) and what Playwright cuts itself (step 5bl's). **Known only later: pieces stay in two ways (findings 22 and 23), and in a third by a line break (24)** |
| (3) a long address, a reply, a table, pages in Japanese and in Thai | holds: an address stands whole, the others are cut between two words or two letters and still say what was read |

The line cannot be struck yet: 22 is a cut by hand that is left.

### 21. A secret that is the name of a property stays in clear (older)

`data.set('totals', { [key]: 1 })`, with the key marked as a secret in the line before: `"Quokka-99-wombat-77":1` stands in `log.jsonl`, `record.json`, the project's `library.db` and the run's events, for all five keys, known first or last. A map by card, by account or by e-mail address is written like that. What is masked in a value is each text in it, and never what a text is kept under. My recommendation: the names of properties are masked as the texts are, where a record is written.

### 22. A value in the record is still cut by hand, inside a secret

`cutValue` in `src/records/events.ts` keeps the first 2,000 letters of a resolved or saved value, the first 500 of a line before and after it is filled, and the first 300 of what a reference is made of, wherever that is. After `run "Echo" passing "it" set to "…"`, where a later line says that a part of it is a secret, the record holds `eyJhbGciOiJub25lIn0X`, 20 letters of the token, and `48 marbl` of the key of several words. It is in `record.json`, `library.db` and the events. The step's line says that no cut by hand is left, and `npm run check:boundaries` passes with this one there, since it cuts by a name and not by a number. My recommendation: it cuts as `keptShort` does, and the check takes any `slice(0, …)` in what is told.

### 23. The word in front of the `…` stays

A message that cuts a secret of several words loses each word of three letters or more, as the call says, but for the last: `it is "word word ****** ****** 3340…"`, `word word Zebra…`. It is in Playwright's own reports, `junit.xml`, `error-context.md` and the log. `WORD` in `src/template/pieces.ts` takes the `…` for a letter of the word, so its hash is another. My recommendation: `…` ends a word.

### 24. Small points

- **A secret that begins with digits, after a line break in a quoted text,** and known only later: `then\n4929 ****** ****** 5528\nword` in a step's error in Playwright's reports. The `\n` is written as two signs there, and `n4929` passes for a pointer to an element, which is kept.
- **A refusal suggests the nearest names however far they are:** no Button is called `東京`, `Did you mean "J" or "A" or "R"?`, which are Sections.

### What was run

- (2) Twenty checks, ten refusals, fourteen saves and reads, a loop, a flow by code and by a line, places called by the key, a dialog, a file given, the console, a request, the address, a service that repeats the key in a long reply, an error thrown, and Playwright's own `expect`. Each file was searched for any five letters of the key in a row, as they are, as JSON, HTML and an address write them; Playwright's trace was left out. A live session was asked by `step`, `snap`, `glance`, `find`, `watch`, `network` and six more. Pictures were not looked at.

## Step 5bg

| Point of the line | Result |
| --- | --- |
| (1) the guards and the nine put-backs | hold: each fails a guard, for the reason the line gives |
| (2) 13 kinds of dialogs, sections, cards, list items and rows, alone and with two others, that give way to the next at once or after 250 ms, led to in nine ways, on a page and on a session: 1,026 lines | no press lands in another dialog, nor in another list item, row or card where there are several. **Not clean: a section alone in the box around it (finding 25), a card or a row with nothing else to tell it by (finding 26).** A thing kept by its place alone (`save the 1st Card as "d"`) goes on to the next, which is finding 7 |
| (3) 12 kinds drawn anew with no id after each press, whose state changes, sorted and numbered anew or not: 864 lines | none lands in another but for finding 7. **Some are lost where the calls do not say so (finding 27), and on a session half of those a test gets through (finding 28)** |
| (4) a window of the desktop | not run: it needs Windows |
| (5) 2,000 rows drawn anew with each press | holds: 1.4 to 1.5 s for a press in a row, 3.0 s for three, 0.6 s to keep a row, as on the commit before the step (1.4, 2.8, 0.6) |

The line cannot be struck yet. **To fix first: 25, where a line presses in a section it did not name, and passes.**

### 25. A section alone in the box around it: the press lands in the next one, and passes (older)

```html
<main><section><h2>Pears</h2><p>One of many</p><button>OK</button><button>Note</button></section></main>
```

OK brings the same with `Plums` in its place. `in the "Pears" Section, click the "OK" Button, then click the "Note" Button` presses Plums' Note and passes. So do `in the Section containing "Pears", …`, a section kept by its words, and `ensure {{d}} is visible`.

| What stands round the section | The line's place is | The second press |
| --- | --- | --- |
| nothing, or a text or another section beside it | the section | refused, rightly |
| a `<div>` or a `<main>` with nothing else in it | **that box** | **in Plums** |

The box holds the heading and all the words, so it is the Section that is found. Its own heading is none, since that stands in a section inside it (`headOf` in `src/snapshot/same.ts`), so it is still the same while any of its words is there, and a `<main>` is never asked what it is called. A page of a router is built like this: one section in a `<main>`. My recommendation: of a box and the one section that fills it, the section is the one found. Then the rest of the step holds as it is.

### 26. With nothing else to tell it by, the next card or row is taken for it (older)

| The one thing there | The lines that press in the next one and pass |
| --- | --- |
| a card with no heading (`In stock`, then its name in bold) | `in the Card containing "Pears", …`, `in the 1st Card, …`, `in {{d}}, …`, `click the "OK" Button in the Card containing "Pears", then click it` |
| a row whose first words are its state | `in the 1st Row, …`, `in {{d}}, …` after `save the Row containing "Pears" as "d"`, and `then click it` |
| a card with a heading, a section with an `aria-label` | `click the "OK" Button in the Card containing "Pears", then click it` |

The calls say that a box with no name is told by any of its words, and that such a row is lost. But where the line itself said `Pears`, and nothing there says it any more, the line did not name what it presses. `in the Row containing "Pears", …` is right: the step asks there whether the words that led to the row are true of it. My recommendation: the same is asked of a box, of a thing kept by its words, and of what `it` stands in.

### 27. Lines lost that the calls do not name

| What the page draws anew | A line that goes on in it |
| --- | --- |
| a heading with its state in it (`<h3>Plums <span class="badge">New</span></h3>` that becomes `Open`) | **lost, alone too; before the step it went on where it was alone** |
| a list item that says all in one text (`Plums is New`) | **the same** |
| a count in brackets in the heading (`Plums (0)` that becomes `Plums (1)`), with another one beside it | lost (older). The call says that it is the same one, which is so only where it is alone |
| rows with a number in front, sorted and numbered anew | lost (older): the number points to one row and the name to another |

Each fails with a reason, and presses nothing wrong. The first and the third are how boards and carts are drawn (`To do (3)`). My recommendation: a heading without its count is a key as well as a check, and a badge in a heading is no part of the name.

### 28. On a session, a page that draws itself anew just after a press loses the next press (older)

Where the page draws anew 20 ms after a press, as one does that asks a server, 10 of 20 lines that a test gets through fail on a live session: `locator.click: Timeout 2000ms exceeded`, or `Button "Next" was removed`. The press was given an element that was drawn away meanwhile, and it waits for that one; a test finds it again by what tells it. An agent that tries such a line on a session sees a failure that is none. My recommendation: a session finds it again as a test does.
