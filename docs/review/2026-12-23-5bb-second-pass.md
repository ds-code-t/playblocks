# Step 5bb: the second pass

Chat `pass-5cl-1223`, 2026-12-23. This chat built none of what it checks. It proves the line of step 5bb (`them` after several, words in no colour, a label of a box, a drop-down with nothing chosen, `set` on a list of several, a date field that goes) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `aabdfe55`, on Linux with the installed Chrome, Node 22.24, two cores. The main cases of findings 1 to 7 were run again at `dc2e4b6a` (steps 6b-7, 5cb, 5bw and 6d-3 in it) and stand. "Older" means that the commit in front of the step (`5e0c530c`) does the same, "new" that the step brought it. Each put-back was made alone in a scratch copy, and so was each mend. Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the put-backs | the guards pass, `drawndate.e2e.ts` nine times of nine. 22 of the 24 put-backs fail one, for their own reason. **Two go unnoticed: `linked` with no box (finding 6), and the drag in `lexPhrase`.** Two beside the line go unnoticed too (small points) |
| (2) `them` after each kind of phrase, and in each slot | 1,408 random runs on pages that stand still, are drawn anew at once or a moment later, are turned round, lose things or change their words: right, but for a wait (finding 3). 56 lines by hand and 18 real tests. **Not clean: a verb of the project's own (finding 1), one of them that is hidden (finding 2), a wait (3), `them` named second (7)** |
| (3) real pages that load | Material UI, Ant Design, Mantine, Vuetify, Element Plus, Bulma, Bootstrap and Tailwind, held against the pixels: what is drawn is seen, and what is not is not, by a page and a session alike. **A check of the past still counts the words of whatever is pressed (finding 4)** |
| (4) real lists of several | PrimeVue's are right in four forms. **Material UI's fails though it is set, and Ant Design's takes away what it is asked to choose, and passes (finding 5)** |
| (5) the read of 15,000 elements | holds: 443 ms before, 450 now (+1.6%); a line on that page 694 and 696. Medians of 11 runs of each, in turn |

Findings 1 to 5 have a step each by now (5cp, 5cq, 5bp), from this pass's messages; 6 to 8 and the small points wait for one, and then the line can be struck. To fix first: 1, which is new and does things nobody asked for in a test that passes. Mends of 1, 3 (a part), 4 and 5 were tried and are below.

## Findings, most important first

### 1. On a page, a verb of the project's own does its way on all of them again (new)

With the verb `poke`, whose way is `click it, then hover over it`:

| Line | On a page | On a session |
| --- | --- | --- |
| `poke every "Pick" Button`, over three | presses Ada, Bo, **Ada, Bo,** Cy, and passes | Ada, Bo, Cy |
| `poke every Checkbox`, over two | ticks both and **unticks the first** | ticks both |
| `ensure every "Pick" Button is visible, then poke them` (older) | the first turn presses all, and so on | right |

The cause: the phrase that finds them ends as one on several, so the last one stands for the group (`groups` in `src/steps/run.ts`). `setThem` with that one alone leaves the group in place, and `it` on the lines of the way is then all of them.

Tried: in `setThem`, `if (!rest) return void groups.delete(first)`. Then the eight lines tried are right and `them.e2e.ts` passes. No guard has a verb of the project's own.

### 2. Of `them`, one that is only out of sight counts as gone (older in what it does; the call is new)

Two buttons, and the press on A hides B or takes it away:

| Line | What it does |
| --- | --- |
| `click the "B" Button, then ensure it is visible`, where B hides itself | fails, as it should |
| `click the "B" Button and the "A" Button, then ensure they are visible` | **passes**, with B hidden, faded out or gone |
| the same with `then click them`, where B comes back after 400 ms | **presses A alone**; `click it` would wait for B |
| `click every "B" Button, then click them`, each hidden for 400 ms by its press | a page presses **the first that is back, of three**; a session all three |
| `click the "Pick" Button in the 1st Row and the "Stay" Button, then click them`, where the table is empty for 400 ms | **presses "Stay" alone** |

It follows from the call as it is written (those that are gone once the next phrase begins are left out). The lead has decided since: a check counts one that is gone as it does with `it`, and what acts leaves the gone ones out.

My recommendation for what acts: tell hidden from gone. One that is on the page and out of sight is waited for, as `it` is, and only one that left the page is left out. And where some are left out the log says how many; now nothing does.

### 3. After a wait, `them` is not all of them

| Line | On a page | On a session |
| --- | --- | --- |
| `wait for every "A" Button, then click them` | presses the first alone, passes (older) | the same (new: it was refused as `4 elements match`) |
| `wait for the "C" Button and every "A" Button, then click them` | C and the first A | the same |
| `wait for 4 "Drop" Buttons and the "Pick" Button in the Row containing "Bo" and the "Pick" Button in the Row containing "Di", then click them` | right | **`"them" has nothing to refer to`** (older) |
| `wait for the "Drop" Button in the Row containing "Di" and the "Pick" Button in the Row containing "Bo" and 4 "Drop" Buttons, then click them` | right | **leaves Bo's Pick out, and passes** (older) |
| `click the "B" Button and the "A" Button, then wait for them`, with B hidden for 400 ms | does not wait for B | the same |

Two causes. `first`, in `listsOn` of `src/steps/run.ts` and in `src/steps/ondriver.ts`, keeps the first element found where the line says `every`. And on a session `them` of a number of things (`lexWait` in `src/steps/lexrun.ts`) holds each by the driver's last frame, where each was found in the frame of its own look. Tried for the second: each is held by the frame it was found in (`itself` in `ondriver.ts`). Then both lines are right.

### 4. A check of the past counts words in no colour on whatever is pressed (older; the step says that it does not)

Over a button that shows its spinner alone (Bulma's `is-loading`, Material UI's `loading`, Tailwind's `text-transparent`):

| Line | Holds |
| --- | --- |
| `ensure the "Save" Button is visible` | no, as it should |
| `ensure the "Save" Button was visible in the last 20 seconds` | **yes** |
| `ensure the "Save" Button was not visible in the last 20 seconds` | **no** |

The same for a Link, a Tab, a Text in one of them, a field by its label, a Checkbox by its words, and an `input` that is a button. A paragraph, a heading, a cell, a row, an item and an alert are right, and the guard in `inkless.e2e.ts` asks about a paragraph and a heading alone.

The cause: `#written` in `src/watch/past.ts` writes `data-pb-shown` from what is read on the element, and that leaves out what is hidden or faded, never what is marked `data-pb-inkless`.

Tried: the texts right on an element so marked are left out of its `read` and `shown`. Then all but a field's label, a Checkbox's words and an `input`'s value are right, and `past.test.ts` passes. The label and the Checkbox's words count in the past where they are faded out too.

### 5. Lists of several: Material UI's fails though it is set (new), Ant Design's does the opposite and passes (older)

Of 18 lines on each, on a page:

| List | Wrong | What it does |
| --- | --- | --- |
| PrimeVue (plain, chips, no prompt, `maxSelectedLabels`) | 0 | |
| Material UI `Select multiple` | 5 | `set the "Ports" Dropdown to "Oslo"`, with another chosen, leaves Oslo alone and then **fails: `the list holds "", where it was set to "Oslo"`** |
| Ant Design `mode="multiple"`, no text box | 8 | `select "Bari"`, with Bari and Cork chosen, **takes Bari away and passes**; `set … to "Oslo"`, with all four chosen, **leaves the other three and passes** |
| Element Plus, Vuetify, Mantine | 0 | |
| react-select | 5 | what is chosen goes by its cross alone: `set` fails and says so, as the call has it |

- **Material UI:** its words stand on the combobox itself, and `holds` in `src/steps/choose.ts` reads `held` alone, which is none there. Tried: `held`, else the text. Then 18 of 18 are right.
- **Ant Design:** the options a person sees say that they are chosen by a class alone (`ant-select-item-option-selected`), so `the "Bari" Option is selected` does not hold either. Tried: that class read in `shownList` (`src/steps/seen.ts`). Then 18 of 18 are right without a text box; with one, the two lines left are finding 11 of `docs/review/2026-12-22-5bj-second-passes.md`. Where it is said is the step's call: in the built-in profile of Ant Design, or by what the drop-down says it holds. A class read by its spelling for every page would go against the rule that such names carry no meaning.

`otherlists.e2e.ts` passes with both. Step 5bp has taken both.

### 6. A label of a box: two fields in it are not asked about, and one with a label of its own answers to both (new)

`<label for="b">Volume</label> <div id="b">…</div>`:

| In the box | `enter "x" into the "Volume" Textbox` | `ensure exactly 2 "Volume" Textboxes are visible` |
| --- | --- | --- |
| two inputs, or two with a prompt each | **types into the first, and passes** | fails, finds 1 |
| two `role="slider"` | asks which | |
| two `input type="range"`, two `role="checkbox"` | presses the first | |
| one input with a label of its own, `Own` | **types into it**: `Volume` and `Own` both call it | |

The call says that a line that names it asks which. And a field with a label a person reads answers to that alone (`src/snapshot/README.md`): the last row goes against it. That row is all the new route in `linked` (`src/snapshot/wordsfirst.ts`) does. Without it every other case is as it is, which is why its put-back goes unnoticed. The rest comes from the label written on the element (`names` in `src/snapshot/snapshot.ts`).

My recommendation: take the route out of `linked`. Why the first of two is taken, where two sliders are asked about, was not looked for.

### 7. `them` named second in a list is the thing in front of it (older)

`click every "Pick" Button, then click the "B" Button and them` presses B twice and no Pick, and passes; so does `click the "B" Button and it`. `click them and the "B" Button` is right. Each of a list is taken in turn, and by then B is `it`. A check reads both at once and is right, but on a session `them` after it leaves B out.

My recommendation: `it` and `them` in a phrase are what the phrase in front was on, for all of the phrase.

### 8. Letters counted as seen where nothing is drawn, and the other way round (older)

Each text was turned round on the page and the picture before held against the one after. On the real pages two are left: words for a screen reader in a button (small points), and this:

- **A prompt in no colour or faded out calls its field:** `the "boot@shop.test" Textbox` is found by a prompt nobody sees. Bootstrap's floating labels, Material UI's and Vuetify's fields with the label in place, and Bulma's `is-skeleton`.

On pages written for it, letters counted as seen where nothing is drawn: a line round them in no colour, a ground in their shape that is transparent, white on white, or not rolled out yet (`background-size: 0`), a part of such a heading that is turned or placed apart (Chrome leaves it out of the shape), a shadow that is white or thrown off the page. And counted as not seen where they are: white letters with a dark line round them (`no ink`, by the contrast of the fill alone). The last is a style that is in use; the others are rare.

## Small points

- **On a session the message is of the wrong thing:** `click them` where each is disabled says `3 elements match every Button "B"` (new: before, `Button "B" is disabled`), and where all are gone `nothing matches every Button "B"`, where a page says `it was removed`.
- **`ensure they were checked in the last 5 seconds`** after a press on two is refused (new: before, it asked about the last alone), while the same with both named holds.
- **`drag 2 Items to the "Bin" Region`** is refused (`3 elements match Item`), where `click 2 Items` takes the first two. Older.
- **`set` stops half done** where a list closes at each choice (Material UI's Autocomplete: four chosen, one taken away) and where chips fill the drop-down (Vuetify, after 6 seconds). It fails, and names a cross that is not the cause.
- **Words for a screen reader alone in a button** (`visually-hidden`, as Bootstrap shows it beside a spinner) are a Text that is visible. In a paragraph they are not. Older.
- **Material UI's drop-down with chips** holds `Cork Bari`, where the other libraries' hold `Cork, Bari`.
- **A Region with a name of its own** (`aria-label="Box"`) also answers to the words in front of it. Older.
- **Put-backs no guard notices,** beside the line's: `them` after a verb of the project's own (`ownSteps` in `src/steps/doers.ts`), and in `turn` of `src/steps/lists.ts` the look at whether `it` is another, where only that half goes (a line with something in front of `click no "Nope" Button and …` would).

## What was run

- (1) The guards once at `aabdfe55`, `drawndate.e2e.ts` eight times more; the 24 put-backs of the line (`lexPhrase` in three, `inInk` in four) and two beside them. What each failed with was read.
- (2) A model on a table of four rows with two buttons in each and two beside it: one to three things by seven forms, after `click`, `hover over`, `ensure`, `verify` and `wait for`, then `click them`, their count, or `exactly n of them`; three seeds, a page and a session; 58 runs more asked what this chat had written wrong (a number in a check wants `exactly`). By hand: each kind of phrase in front, and each place after. In a project: a verb of its own on `every`, a list and a number, two lines beside each other (right, each has its own `them`), a place in front, pictures, saves. Each way for one of them to hide or go, with fourteen lines after.
- (3) Bundled from npm: Material UI 9.6, Ant Design 6.7, Mantine 7, Vuetify 4.4, Element Plus 2.14, Bulma 1.0, Bootstrap 5.3, Tailwind; 85 texts and prompts there and 41 on a page written for it, on a page and a session; five of the nine pages by a check of the past too. On the tree before the step 16 more are wrong.
- (4) Eighteen lines (`ensure`, `set`, `select`, one after the other, a name that is not there) with none, one, two and all chosen, on 14 lists: one each of Material UI's, Ant Design's and PrimeVue's on a page and a session, the others on a page.
- (5) 14,965 elements in a table, a change before each read; also with every second text cut out of a gradient or in no colour, where the read costs no more either.
- Not run: `them` after a drop of several files; Chakra; a list of several in an app.
