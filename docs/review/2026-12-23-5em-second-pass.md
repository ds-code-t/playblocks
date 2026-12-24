# Step 5em: the second pass

Chat `pass-5ex-1223`, 2026-12-23. This chat built none of what it checks. It proves the line of step 5em (each of several has its turn: a loop, `every` and a repeat group on a list that reloads) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `a7df6a19a`, on Linux with the installed Chrome, Node 22.24, two cores. Findings 1, 2, 4 and 5 were run again on the code of `68f0f04ce` (steps 5dn, 5dv, 5dy, 5dz and 5dx in it) and stand. "Older" means that the tree before the step (`0875b4071`) does the same, "new" that the step brought it. Each put-back was made alone in a scratch copy. Nothing ran on Windows; the app is a recorded one.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the put-backs | both files pass. The 16 put-backs the line names all fail them. Of 18 more beside the line, nine go unnoticed (finding 6) |
| (2) every kind of loop, on lists that reload | some 4,000 lines on a page and a session. **Nothing is done twice, on another row or on a new one.** Lists drawn whole, late, in a frame, in a dialog, with a question at each press, in a box that scrolls, in an app, and pages loaded anew: right. **But a line passes with a row left out that is there (findings 1, 2 and 5), and a page's loop stops now and then at one that is only gone (finding 3)** |
| (3) what a still list costs | the same as before the step, within what two runs of one tree differ by |

The line can be struck once 1 to 4 have a step. **To fix first: 1 and 2, where a line passes with a part of the rows left out.** The log names each of them, but it calls gone what stands on the page. Mends of 1 to 4 were tried together, some 90 lines in seven files; what passes with them is at the end.

## Findings, most important first

### 1. Urgent: a row called otherwise since is left out, though it stands there (the step's own call)

The plainest page: a list that marks the next one in its words, drawn anew at each press.

```html
<li>Next: Account <button>Do</button></li>     <!-- after a press on it: <li>Account …</li> -->
<li>Address <button>Do</button></li>           <!-- … and <li>Next: Address …</li> -->
<li>Payment <button>Do</button></li>
<li>Review <button>Do</button></li>
```

| Line, at the default time, on a page and a session | What it does |
| --- | --- |
| `for every Item, click the "Do" Button in it` | **presses Account and Payment, and passes.** The log: `item 2 of 4 is gone; skipped`, `item 4 of 4 is gone; skipped` |
| the same where the others say `(locked)` and `(next)` | **Account and Review, and passes** |
| `click every "Do" Button` | presses Account and stops: `element 2 of 4 cannot be told apart` |

The same with one row renamed in a table, in all three ways to loop over the rows. Where a name has a cell of its own, the row is known by it and all is right.

The cause: `mayBeAmong` in `src/steps/turns.ts` lets a stranger count only where it has the words of the one that is missing, or where none of the others is told. Here the others are told and the words differ, which is the case itself. The step lists it as a call, and its unit test asks for it (`Another came, and the others are told: it is not this one`).

My recommendation: a stranger that stands **in the place** of the missing one, between the same neighbours, stops the line as well. One that comes at the end or on top is still another. Tried, some 10 lines: both lists stop at the second one, and a new row at the end stops nothing.

### 2. Urgent: once one is gone for good, the next that is away for a moment is left out (the step's own call)

After the first one that did not come back, one that is away is given up when those beside it stand still for three looks, 0.2 seconds. A row that takes longer to load than that is passed over, and the line passes:

| The press on Ada takes Bo away for good, and then | Pressed, of Ada, Cy, Di, Ed |
| --- | --- |
| each press draws the rows one by one, 0.4 s apart | **Ada, Cy, Di** |
| the same, 0.25 s apart | Ada, Cy, Di in most runs |
| the press on Cy has Di's row load itself anew, 0.6 s | **Ada, Cy, Ed** |
| the press on Di has Ed's row load itself anew, 0.6 s | **Ada, Cy, Di** |

Every kind of loop and `every`, tables, lists and rows with an id, on a page and a session, whatever the step's time. Without Bo gone, all of these are right.

My recommendation: one that is given up early is not called gone yet. When the rest are done it has another turn, with one more whole wait for all such together, and only then does the log say that it is gone. It costs a line with two or more gone one by one a second wait of 5 seconds. Where something stands in its place meanwhile (a row that says `…`), it has its whole wait at its own turn.

Tried, some 35 lines: `Turns` gives the places in their order (`order`), which the four callers go through. All rows above are pressed then, the late one last. One wait still does for the buttons in rows that go with their row.

### 3. New: on a page, a loop stops at one that is only gone

`for every "Pick" Button, click it`, on a list that draws itself anew every 0.1 to 0.4 seconds, where the press on Ada takes Bo away: **9 of 40 runs stop** with `item 2 of 5 cannot be told apart since the page changed`, the others leave Bo out as they should. The other ways, and a session: none of 200. So a test fails now and then.

The cause: `inTurn` holds those the words name now against those that are told, and on a page each is read in a frame of its own. A list drawn between two of them is all strangers.

Tried, 3 lines: where one of the others comes from another frame than those named, both are read again. Then none of 45 stops.

### 4. A loop over the things pressed stops where a press loads the whole page (older)

| Each press loads the page anew | `for every "Pick" Button, click it`, on a test's page |
| --- | --- |
| a form that is sent, a link, a `fetch` and then `location.reload()` | **stops at the second in 21 of 21:** `locator.click: Timeout … waiting for locator('pb={"pin":"p247"}')` |

The other four ways to go through them, and a session, are right for a form and a link. Before the step they lost rows there: of 210 lines 91 stopped or passed with rows left out, now 32. What is left is this one, and pages that load themselves a moment after the press (`fetch`), where a press that waits for its button stops with `it was removed`.

The cause: a pin holds an element in its own document, and does not go into the next one. The turn finds the row in the new page by its words, but `it` still has the pin (`givenHeld` in `src/steps/pagefind.ts`).

Tried, 6 lines: where a pin finds nothing, the element is told by its keys in the frame of now, on a page and a session, and the pin is set again there. Of the 210 lines three stop then, all where the page took the button away for good while it was pressed.

### 5. For Dan: a list that is away for longer than the step's time

Where the first press empties the list for longer than one wait, the line does **one of five and passes**, with four lines in the log. This is the step's most doubtful call, and in every way to loop. It cannot be told from a press that rightly clears all the others.

My recommendation: where none of those found is there any more, those done already included, the line fails and says `1 of 5 was done; the list did not come back`. A person who means a press that clears the list says `any`. At the least `every` should log it as a warning, as a loop does; now it is `info` in the one and `warn` in the other.

### 6. Guards: nine put-backs that neither file notices

| Put back | What it would take |
| --- | --- |
| no line in the log for one that is gone (`recordEvent` in `inTurn`) | the log read in one case with Bo gone |
| a loop, and a repeat group, of which none was there by its turn passes (`found` in `noneForEvery`; the end of `repeat.ts`) | a page that empties itself between the find and the first turn |
| on a session, `for the first 2 Rows` runs them all (`first` in `eachMember`) | that line on a session, with a reload |
| one out of sight is given up after three looks once another is gone (`now === 'gone'` in `at`) | Bo gone, Cy hidden for 0.6 s |
| `every` runs each in no turn (`during` in `finder.ts`) | a verb of the project's own that loops, under `every` |
| every phrase waits for `it`, not only one that acts (`acts` in `whileComing`) | a unit test beside the one for `click` |
| one neighbour asked on each side in place of three; the lost ones asked as well | these change only the time |

`reloadlist.e2e.ts` holds two lines to a time (`most`), and fails for that alone on a machine that is busy with other browser runs.

## Small points

- **With step 5eg, which has them on its tree** (its message of 17:09): a list that saves a field as it loses the focus and is drawn anew, where `set every Textbox to "y"` fills every second row and passes; and `for every Row as "r":` with two steps in `{{r}}`, which stops where the list is away for a moment, though `it` is waited for.
- **For step 5eg as well:** `drag every Row to the "Bin" Section`, on a list that is drawn anew 0.06 to 0.25 s after each drop, passes with rows dropped nowhere in 37 of 72 runs. It is finding 4 of the pass of 5bx, in a loop the rule and not the exception.
- **For step 5en:** kept rows that come back with other words. `for all of {{rows}}` does the first and passes, in each of 27 ways the list was drawn again.
- **A press can be lost** where the page draws the list between the button going down and up: 2 of some 1,700 presses, on lists drawn anew every 0.1 s. The line passes. Older, and any press's.
- **One that goes a moment after its turn began stops the line** (`Button "Pick" was removed`), where one that went a moment before is left out. Which of the two depends on the time. My recommendation: where nothing was given yet, the turn is asked again.
- **A new row whose button is called like the missing one's stops `click every "Pick" Button`,** though its row says other words. It stops, so nothing passes wrongly; the words of the row would tell it.
- **On a session, once:** `enter "x" into the Textbox in it`, on a list drawn anew as it was found, said `"enter" needs the tag typeable, which what "it" is does not carry`.

## What was run

- (1) Both guards. Each put-back alone: 25 against the unit file, and 18 against the browser file, those that failed only for the time run again with nothing beside them.
- (2) Five lists (a table, one with ids, a list, cards by their buttons, bare buttons) and two whose words change, five ways to go through them, 33 things a press does to the list, on a page (`runSentence`) and a session (`runOnDriver`): 2,442 lines. Each row has a number that the page does not show; a press logs it, and what was pressed, in which order, what is there at the end and what the log says are held against one another. Then rows that say the same words, a frame, a dialog, a question to answer at each press, a scrolled box, lists that draw themselves on and on (some 1,000 lines); pages loaded whole from a server (210 lines on each of three trees); 29 lines with each verb, a number, a part of the set, a loop in a loop, named rows and several phrases, on rows with fields (290); 29 real tests with `pb()` and `repeat` (steps under a loop, conditions, checks, saves, a flow, a loop in a loop, repeat groups); and a recorded Windows app whose rows go and come (30).
- (3) A hundred rows, twice on each tree, page and session: `for every Row, click the "Pick" Button in it` 27 and 28 s before, 27 and 30 s now on a page, 13 to 15 s both on a session; `click every "Pick" Button` 10 s before, 10 and 13 s now on a page, 10 s both on a session.
- With the mends of 1 to 4: 180 lines of the cases of 1 and 2 and their neighbours, 210 with whole pages and 135 of finding 3 are as told above; `reloadlist.e2e.ts`, `them.e2e.ts`, `ondriver.test.ts`, `them.test.ts` and `ordinals.test.ts` pass; `turns.test.ts` passes but for one word, since one given up early has a word of its own there.
- Not run: a real app, a live desktop, a list in a closed shadow root, a virtual list that takes rows out of the page as it scrolls.
