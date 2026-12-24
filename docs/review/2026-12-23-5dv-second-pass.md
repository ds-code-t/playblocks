# Step 5dv: the second pass

Chat `pass-5fj-1223`, 2026-12-23 and 24. This chat built none of what it checks. It proves the line of step 5dv (a kept thing, and `it`, is itself or nothing) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `fee7fba7f`, on Linux with Chrome 159, Node 22.24, two cores. The main cases of findings 1 to 5 were run again at `f0ff691f0`, on a page and a session, and stand; on a page once more at `119e58938`, with step 5fw in. "Older" means that the tree before the step (`0dd60d565^`) has it too, "new" that a step brought it. Each put-back was made alone in a scratch copy; the mends were tried together in another. The pages are this chat's own, with React 18 and Vue 3 among them. No desktop app was at hand.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the put-backs | hold: the guards pass, and each of the six put-backs the line names turns `keptbeside.e2e.ts` red, on a page and a session. `named.e2e.ts` notices none of the six. Of 25 more, ten go unnoticed (finding 6) |
| (2) a kept button is itself, or the line stops | **not clean.** Of 3,010 rows and list items drawn anew at random the button was itself, or rightly gone, in 2,485; 127 stopped though it was there; **81 gave another one** (findings 3 and 4), and 207 one with a new name in its place, which is the step's call. The checks have more: **`does not exist` holds of a row in sight (1 and 2)** |
| (3) a loop over 1,000 rows | holds: 50 and 52 s on a page with the step, 52 s twice before it; on a session 17 and 18 s, and 18 s twice |
| The other calls of the step | hold as they are written, on a page and a session, but for the list in a text (finding 5): the names as they stood, a part of a map, `wait for` that asks which, one that hid (six ways to hide), a twin in a frame, in a shadow root and with an id |

**Findings 1 to 5 are urgent:** in each a check holds that should fail, or a line presses another thing and passes. All went to the lead as they were found. The line can be struck once they have a step. Mends of all five were tried together, some 75 lines in five files; what passes with them is at the end.

## Findings, most important first

### 1. A test of a delete passes with the row in sight (new with step 5eg for several rows; older for the only one)

Three orders, each in another state: `Milk | Open`, `Buns | Closed`, `Eggs | Held`. The app has a fault: its Drop button takes nothing away, but marks the row (`Milk | Dropping`) and draws its table anew.

| The line | |
| --- | --- |
| `in the 1st Row, click the "Drop" Button, then ensure it does not exist` | **holds** |
| `save the 1st Row as "order"`, `click the "Drop" Button in {{order}}`, `ensure {{order}} does not exist` | **holds** |
| `ensure {{order}} is not visible`, `ensure the "Orders" Table does not contain {{order}}` | **hold** |
| the same, saved as `the Row containing "Milk"` | fails, as it should |

So it is for a cart of one item whose number changes from 2 to 1, there also before step 5eg, and for a button kept in such a row.

The cause: a row named by its place is told by each of its words that tells every row apart, and is another once one of them is (step 5eg's call; its price is listed there for a press, which stops). A check of absence takes "another" for "gone". Step 5dv's own call is that a line that asks stops where nobody can tell, but `mayBe` in `src/snapshot/identity.ts` does not hear of this case.

Tried, some 15 lines there: one that stands in its place and says the first of the words it is called by, while others of them have changed, may be it. All of the lines above stop then with `nobody can tell whether {{order}} is there`. Where the row is gone, or `Buns` stands in its place, they hold as now. One with a key of its own (`id`, `data-id`) is left out: its key alone tells it.

### 2. `does not exist` holds of a thing that has a twin by now (older)

A list with one `Milk`. `save the "Milk" List Item as "k"`; a second Milk is added, and the page writes its list again:

| The line | |
| --- | --- |
| `ensure {{k}} does not exist` | **holds**, with both in sight |
| `ensure the "Todo" List does not contain {{k}}` | **holds** |
| `ensure {{k}} exists`, `click {{k}}` | fail: it is not there |

The same for a row, and for a button in a card with no markup once a second card has one. With two of them from the start it stops, as the step's call says.

The cause: `alikeIn` keeps what it takes to say "it could be any of these" only for a thing that has a twin as it is kept.

Tried, five lines: it is kept for every one that no id tells, and asked once two say the same. The lines stop then: `it could be any of 2 elements`.

### 3. A button the page writes over is pressed as the one it was (older)

A list drawn with no keys uses its elements again. In React `actions.map((a) => <button>{a}</button>)`, in Vue a `v-for` with no `:key`. A row has Edit, Copy and Delete, and Copy goes:

| The line | |
| --- | --- |
| `save the "Copy" Button in the 1st Row as "k"`, Copy goes, `click {{k}}` | **presses Delete**, and passes |
| `click the "Copy" Button in the 1st Row, then click it`, where the press takes it away | **presses Delete**, and passes |
| `ensure {{k}} does not exist` | fails, though it is gone |

So in a row, a list item, a card and a bar in none of them. Drawn anew, the same row is told right.

The cause: an element the page kept is held against what its row says (`isWrittenOver` in `src/snapshot/same.ts`, step 5eg), never against what stood beside it, which is what the step asks of one drawn anew.

Tried, some 25 lines in `same.ts`, `identity.ts` and `src/steps/pagefind.ts`: such an element is another where `stillBeside` gives another, or none. One trap: of several buttons one may be the chosen one (`Chosen`, `Choose`, `Choose`), and a press only moves the word. So where all the words that stood there stand there still, the element goes on. With that, a button that follows (Follow, Following), Edit and Delete that become Save and Cancel, a count, a stepper, Show and Hide with a button added in front, and one of two or three chosen all go on in React.

### 4. In a row drawn anew, one of several with a label, and a button in a cell of its own (new and older)

| The row, the kept button, and what becomes of it | `click {{k}}` |
| --- | --- |
| `red [Remove] blue [Remove] green [Remove]`, blue's; blue goes with its button | **presses red's** (before the step, green's) |
| a cell each: `Edit`, `Delete`, Edit's; now `Delete`, `Undo` | **presses Delete** (older) |
| a cell each: `Edit`, `Delete`, Edit's; the two change places | **presses Delete** (older) |

The causes, both in `stillBeside`: the last of several alike is taken for the kept one because green still follows it, though what named it went with it; and a cell is told by its place in the row whatever it says, a cell that holds nothing but a button too. The step's call on cells speaks of data (`3` that becomes `4`), not of buttons.

Tried, eight lines: where fewer are left, only the side the labels stand on counts (in front of each, or behind each); and a cell that holds only a button is told as a button is. Of the 81 wrong answers 31 are left, and 23 more are told as themselves. Five of the 31 are one single change, four of these a cell with a label and a button that moved. In the others two things changed at once, one gone and one added.

### 5. A list is refused in one place and always holds in the others (older; a call of the step)

After `save every Cell text as "names"`, on the table that holds them all:

| The line | |
| --- | --- |
| `ensure the "Orders" Table does not contain {{$all(names)}}` | refused, as the call says |
| `ensure no Row containing {{$all(names)}} exists`, and with `wait for no …` | **holds** |
| `ensure the 1st Row's label does not contain {{$all(names)}}` | **holds** |
| `ensure {{note}} does not contain {{$all(names)}}`, two values, `does not start with` too | **holds** |
| `if "Ada Lee" does not contain {{$all(names)}}, …` | **goes on** |

The cause: the refusal stands where a thing on the page is claimed to contain it (`asked` in `src/lexicon/evaluate.ts`), not where the comparing is done.

Tried, some ten lines: the refusal stands in `compare` (`src/lexicon/compare.ts`), and once in `wordsAsked`, which has the finder look first. All of the lines above are refused then, and the ones with `any of`, `all of` and `none of` answer as before.

### 6. What no guard notices

Ten put-backs that leave the guards of the step green, seven of them with a line that then goes wrong:

| Put back | The line |
| --- | --- |
| `isNeighbour` in `stillBeside` is false | Undo, Remove, Move, Copy that become Copy, Remove, Move: `click {{k}}` of Undo presses Copy |
| the only one alike in its place is not taken | of the boxes Red, Blue and Green, Blue goes: Green is found by its words alone, with a warning |
| `asTheyStand` keeps the values themselves, no copies | `save the Row containing {{m.who}} as "x"`, then `m.who` is another: `{{x.query}}` is another row |
| a hidden twin may be it (`mayBe`) | of two alike one is deleted and one hidden: `ensure {{k}} does not exist` stops |
| `lookUntil` in `src/steps/checks.ts` stops at once where nobody can tell | `click the 2nd "Go" Button, then ensure it does not exist`, where the list is written twice: stops at the first |
| `oneMeant` in `src/steps/lists.ts` does nothing | `wait for the "Pick" Button` with three there passes |
| a list in a text is not refused | the first line of finding 5 holds |

No line was looked for with the other three: neighbours that changed places (`crossed`), two shown for a moment in a wait (`awaited`), and the marks of a name that `asTheyStand` keeps.

## Small points

- **Buttons with only a picture on them** (`<button><svg>…`, no words and no label) are told by their place while as many stand there. With the first gone and another added at once, `click {{k}}` presses the one that moved up: 143 of 1,850 rows, against 81 of 3,010 with words. What is drawn in them (the picture's address, its class) is not asked.
- **A box with its label** (`<label><input> Red</label>`) counts as data, so its words do not name it: where the boxes change places, the line stops though a person could tell. With `label` among what is called by its words, two words in `sideBySide`, 32 more of 3,010 are told as themselves, and 19 fewer are another.
- **A name that ends in `.live` or `.query`** is saved and never read again: after `save the 2nd "Pick" Button as "m.live"`, `click {{m.live}}` looks for the words `Pick` and stops at six of them. It should be refused as it is saved.
- **For the pass of step 5eg (5fv), a press in another row:** where a list drawn with no keys has a row put in front, the element of the kept row says what the row before it said. It is taken for the same one if that says anywhere a word that told the kept one: `Bread | Closed | Closed` that becomes `Rice | Closed | New`, or `Bread | Open | Closed` that becomes `Plums | 4 | Open`. Five times in 1,118, on a page and a session; that step's call (`one text that stays says that it is the same one`) asks this before it asks what the row beside it said. The mends here change nothing in it.
- **On a session a check of the past** of a kept thing that hid says that the thing is found by nothing, and not that a session keeps no past, as it says of one in sight.
- **What a copy of the names costs:** a save whose words name a part of a 5 MB value takes some 70 ms more. Nothing to do.

## For Dan's look

- **Finding 1 stops a line that holds today** where the only item of a cart gives way to another of the same name. My recommendation: stop, as the step's call says.
- **One of several chosen, or a list in another order (finding 3)?** `Edit, Delete` that a list with no keys writes as `Delete, Edit` looks just as `Chosen, Choose` that becomes `Choose, Chosen`. The mend takes it for the second, which is far more common, so the first presses Delete still. My recommendation: as tried.
- **A new name in its place** (the step's call: `Edit` that gives way to `Share` is taken for `Edit`, renamed) is the most common wrong answer left, 207 of 3,010 here, since this chat's pages do it often. In an app a button that changes its word where it stands is far more common. My recommendation: leave it.

## What was run

- **(1)** The unit file and the browser files `keptbeside`, `named`, `keptinside` and `latesteps`. The six put-backs of the line and 25 beside them, each alone against its unit file or its browser files; the ten that went unnoticed also together against three unit files and `keptbeside`, `named`, `keptinside`, `itidentity` and `held`, and those of finding 5 and of `wait for` against seven browser files more and the unit tests of `src/lexicon` and `src/steps`.
- **(2)** Rows, list items, articles, cards with no markup and trees of 1 to 4 things with 1 to 4 buttons, with words, twins, and twins with a label; one button kept, then one or two changes (one taken, added, moved, renamed, one for another, other data, a row taken, added or moved). Over snapshots alone 3,743 of them with buttons, 2,331 each with labelled boxes, buttons with a label, buttons with no words and boxes with words behind them, and 2,811 trees. In Chrome 658 on a page and 460 on a session, drawn anew whole, by row, by a patch that keeps elements by key, and by one that uses them again by their place. Of the 658, 45 stopped though the button was there, 35 of them in cards that nothing marks as cards.
- **By hand beside them:** 14 React and Vue pages; seven ways a name in the words of a kept thing changes later; parts of maps as a thing, a place and a value; 13 forms of `wait for`; some 35 lines with a list.
- **The mends together,** with the type check: the 1,172 unit tests of `src/snapshot`, `src/steps`, `src/lexicon`, `src/watch`, `src/data`, `src/driver-browser` and `src/template` pass. So do, on Chrome, each alone, `keptbeside`, `named`, `writtenover`, `keptinside`, `itidentity`, `drawnanew`, `drawnaway`, `held`, `them`, `keptvalues`, `keptframes`, `severalthings`, `twopages`, `every`, `flowplaces`, `reloadlist` and `past`. The loop over 1,000 rows takes 58 s with them and 57 s on main. They are not on main.
