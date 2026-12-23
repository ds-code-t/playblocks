# Step 5cf: the second pass

Chat `pass-5dg-1223`, 2026-12-23. This chat built none of what it checks. It proves the line of step 5cf (a new tab's first answers, blocks left running, a Mac's signs, what contains a kept thing) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `66194fc4`, on Linux with the installed Chrome (159), Node 22.24, two cores. Findings 1 to 5 were run again at `559028ae` (steps 5cw, 5cx, 5cp, 5ct and 5cg in it) and stand. "New" means that step 5cf brought it, "older" that the commit in front of it does the same (`474789aba^`, and `686f8652^` for its last part). Each put-back and each mend was made in a scratch copy. The pages are this chat's own. No Mac was at hand: its presses were sent to the real window as a Mac sends them, with the browser saying that it is one.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the put-backs | hold: the guards pass, and each of the 22 put-backs the line names fails its file. Of 22 more of this chat's own, ten go unnoticed (finding 8) |
| (2) tabs that open and ask | hold: by a link, `window.open`, a form, a redirect, a popup, with `noopener`, through `about:blank`, several from one press, with a service worker, one closed before it answers; 28 written lines four times each, and 120 random lines with 236 waits, each given its own |
| (3) blocks nested and left running | hold: 54 ways to nest a lock, `walk` and `works` with each other and with `step`, `softly` and `attempt`; none of 216 blocks left running pressed or failed anything in the next test. Awaited, in a test, a flow, hooks and fixtures, all does what it did before the step, but for **a lock held by a worker's fixture (finding 5)** |
| (4) a Mac's signs in the window | hold: eight signs in each of 30 fields, a value on the canvas, the picker, the code editor, the data editor and a definition's form among them, are typed, and the window stays where it is; outside a field the commands run. **Not clean: the page's picture, which takes typing too (finding 7)** |
| (5) `contains` and `with` a kept thing | holds for what the step set out to do: 1,959 random questions, on a page, in a frame, in a shadow root and on a session, against the page's own answer, with the thing moved, renamed, drawn anew and taken away; 385 about the past; 39 in an app; in loops, flows, tabs and closed tabs. **Not clean: what stood beside the thing (finding 1), names of other letters (finding 2), a set with no how-many word (finding 3), a thing drawn anew beside its twin (finding 4), the past of what is gone (finding 6)** |

**Findings 1 to 4 are urgent:** a line presses something else or a check holds, and the test passes. Only 4 is new. All were sent to the lead as they were found. The line can be struck once 1 to 7 have a step. Mends of 1, 2 and 7 were tried together; what passes with them is at the end.

## Findings, most important first

### 1. Urgent: in a row, what stood beside a thing is taken for it once it is gone (older)

```html
<tr><td>Milk</td><td><button>Edit</button> <button>Delete</button></td></tr>
```

| The page takes Edit away after `save the "Edit" Button in the 1st Row as "k"` | What happens |
| --- | --- |
| `click {{k}}` | **presses Delete**, passes, and no warning is kept |
| `ensure {{k}} is visible` | **holds** |
| `ensure the 1st Row contains {{k}}` | **holds** (before the step it failed, by the words) |
| `ensure {{k}} does not exist` | **fails** |

With no name it is the same: where a press on Edit takes it away, `click the 1st "Edit" Button, then click it` presses Delete. So it is with two buttons of one name in a cell (`red [Remove]`, `blue [Remove]`): with the first kept and gone, `click {{k}}` removes blue. On a page and on a session, in a row, a list item and an `article`; in a Section it is told right (`{{k}} is there no more`).

The cause: `sameOf` in `src/snapshot/same.ts` finds an element inside its row by its place and its tag alone (`inside`). When the first of a tag goes, the next moves up into its place, and nothing asks what it is called. That a button may change its words where it stands (Edit becomes Save) is why the words are not asked.

Tried, some 45 lines in `same.ts`, `identity.ts` and `src/steps/pagequery.ts`: with an element is kept what each of its tag in the row said, and how many said so. One that says what a neighbour said is that neighbour; one of several alike, where fewer are left, is not told. A button with new words at its place is still the same. Every line above is right then.

### 2. Urgent: a kept thing whose name is no plain word is only its words (older)

`save the 2nd "Buy" Button as "second buy"` is taken, and so are `käufer`, `2nd` and `order.buy`. With two "Buy" buttons in two rows:

| The line | `buy2` | `second buy` |
| --- | --- | --- |
| `ensure the 1st Row contains {{…}}` | fails | **holds** |
| that row gone, `click {{…}}` | stops: `{{buy2}} is there no more` | **presses the 1st row's**, and says nothing |
| `ensure {{…}} is in the 2nd Row` | holds | stops: `"in" does not compare values` |
| of a Row kept so, `in {{…}}, click …` | goes there | stops: `a value ("Milk Buy") is nothing on the page` |

The same for a name in backticks, which is how the Workbench writes one with a dot, and for a part of a map (`{{m.buyer}}`), which a flow is handed as the thing.

The cause: the pattern in `namedIn` (`src/steps/named.ts`) takes Latin letters, digits, `_`, `$` and `-`, and `namedElement` (`src/data/named.ts`) follows one index and no path.

Tried, some 20 lines: `namedIn` takes any name that `parsePath` reads, and `namedElement` walks the path to an element. Every line is right then. One trap: a number right after the name is one of all that was saved under it, and has to be asked before the last of them is taken for the element.

### 3. Urgent: `does not contain {{$all(ks)}}` always holds (older)

After `save every "Pick" Button as "ks"`, on the table that holds them:

| The line | |
| --- | --- |
| `ensure the "Orders" Table does not contain {{$all(ks)}}` | **holds** |
| `ensure the "Orders" Table contains {{$all(ks)}}` | fails |
| the same with `any of`, `all of`, `none of` or `exactly 1 of` in front of the set | right |
| `… does not contain them`, right after a line that names them | right |

So for values (`save every Cell text as "cs"`). With no how-many word the set is held against the page as its JSON text, which stands on no page, so one of the two can never hold and the other never fail. The calls of step 5bn refuse a check whose answer is the same whatever the page shows.

My recommendation: refuse it, and offer the line with `any of` and with `all of`. The other way is to read it as `them` is read, one of the set. Not tried.

### 4. Urgent: `does not contain {{k}}` holds of a thing drawn anew beside its twin (new)

A list with two items that say `Milk`. `save the 2nd "Milk" List Item as "task"`; the page writes its list again, with nothing changed:

| The line | Before the step | Now |
| --- | --- | --- |
| `ensure the "Todo" List does not contain {{task}}` | fails | **holds** |
| `ensure the "Todo" List contains {{task}}` | holds | fails: `{{task}} is there no more` |
| `ensure {{task}} does not exist` | holds | holds |
| `click {{task}}` | stops: gone, `or was drawn anew with nothing that tells it from others` | the same |

The action says that it cannot tell. The check takes that for gone, and passes on a list where nothing was deleted. Of the 1,959 random questions, 17 were answered wrongly for this, and two for finding 1.

The identity check knows the difference: `sameOf` answers `several` where it could be any of them and `none` where it is not there. My recommendation: what holds because a thing is gone (`does not contain`, `does not exist`, `is not visible`) stops at `several`, in the words `click` has. Not tried.

### 5. A lock held by a worker's fixture refuses its own last line (new; a listed call)

```ts
account: [async ({ browser }, use) => {
  await lock({ key: 'account' }, async () => {
    await use('ada');
    await pb('click the "Log out" Button', { page });
  });
}, { scope: 'worker' }],
```

Two tests pass, and the run ends as an error: `what a test left running stopped between two tests: … the step at shop.spec.ts:8 did not run: its test "one" was over; 0 failed, 2 passed`, with an `await` that is missing as its cause. None is. Before the step the line ran.

The step lists it as a call, as it is inside a `step`. This chat would weigh it higher: an account that one worker holds for all its tests is what a lock is for, and nobody is logged out any more. Nothing tells `asHere` (`src/data/context.ts`) that a fixture called it and not the test. My recommendation: a block begun before its test's body has begun is of no test, as plain code in such a fixture is; if that cannot be known, the refusal names this case and the guide shows the way round (log out behind the lock). Not tried.

### 6. A check of the past stops once the kept thing is gone (new for `contained`)

`save the "Task A" List Item as "t"`, then the item is deleted:

| The line | Before the step | Now |
| --- | --- | --- |
| `ensure the "Todo" List contained {{t}} in the last 1 minute` | holds, by the words | stops: `{{t}} is found neither by its identity nor by its description` |
| `ensure {{t}} was visible in the last 1 minute` | stops | stops |

What was there and is not now is what the past is asked for. Nothing passes wrongly. The cause: `keptThings` and `pastThing` in `src/steps/run.ts` look for the thing on the page of now (`holdNamed`) before they look back. What it was kept by should do, asked of each moment. Not tried.

### 7. On a Mac the page's picture takes no sign typed with Alt (older)

Page and Record shows the page as a picture, and what is typed on it goes to the page. With a field of the page in focus there:

| The press | The page gets | The window |
| --- | --- | --- |
| Alt+3 on a British Mac (`#`) | nothing: the keys `Alt+#` | **goes to another panel** |
| Alt+2 on a British Mac (`€`) | nothing | stays |
| Alt+L on a German Mac (`@`) | nothing | stays |

So no mail address can be typed into the page there. The cause: `#mirror` is no field to `shell.js`, and its own handler in `app.js` sends each press with Alt as a key.

Tried, six lines in `keys.js`, `shell.js` and `app.js`: what a Mac types by Alt is typed there as in a field. All are right then.

### 8. What the guards do not notice

Ten put-backs, eight with a line that then goes wrong:

| Put back | The line |
| --- | --- |
| `wait` in `src/steps/arrivals.ts` does not call `listen` | `wait for the "/api/tick" Request`, alone on its line, over a page that asks by itself: never comes |
| `asHere` does not ask `still` as it begins | `walk(async () => { … })` with plain code, begun in a `step` once its test is over: runs |
| `heldIn` in `src/lexicon/evaluate.ts` minds no adverb | `ensure the "Side" Section loosely contains {{k}}` |
| `readsWords` there knows no kept thing | `ensure exactly 2 Rows text containing {{k}} exist` |
| `keptBy` in `src/steps/named.ts` gives no names | `enter the 1st Cell text in the Row with {{k}} into the "Name" Textbox`, with `k` kept in another tab |
| `asksWords` asks no list | `ensure the 1st Row contains ("Bo" or "Cy")` does not say what the Row holds |
| `tooMany` is false | `ensure at most 1 Row contains ("Bo" or "Cy")` names the one Row that is right |
| `keysOf` in `src/data/written.ts` keeps nothing | a thing saved to the run is lost once Node clears its memory; a unit test with `--expose-gc` shows it |

No line was found for the other two, both in what `src/data/context.ts` says of a failure that comes late (`EndSignal` in `asHere`, the place in `refuseLeftOver`).

### 9. Small points

- **A button moved from a row with a key to one with another key** (`data-id`, `id` on the rows) is `there no more`, though it is that very element, so the row it stands in does not contain it. A list that uses its rows again looks the same (older; the identity check's rule). Cards moved between columns are right, with keys and without.
- **`ensure {{k}} is in the 2nd Row`, once it is gone, says `it holds for 0 of 0`** and not that it is gone, where `contains {{k}}` says so.
- **`ensure the 2nd Row contains the {{k}}` fails as `ensure: it holds for 0 of 1`,** with no line named (older).
- **"Focus the canvas" (Alt+2) and "Focus the Chat" (Alt+4) put the focus nowhere,** on every system: Blockly's drawing takes none, and the first button of the Chat is hidden (`focusPanel` in `src/workbench/site/shell.js`; older).
- **`walk` in `afterAll` fails with the last test's failure** where that test had one, though its own lines passed (older).

## What was run

- (1) The five unit files and the eight browser files, on main and with each put-back alone. The scratch copy's build of a changed file is the same, byte for byte, as `npm run build` gives.
- (2) Beside the tabs: waits by the tab's own address and by what it asks, at once, on load and half a second later, in the order the tabs opened and in any other, from the tab in front and from the one just opened. A tab that a later phrase works says what came before it, by the rule.
- (3) Each nesting with a press, a failure, a value and one begun late. The awaited ones, 57 nestings, each with a press, a press that finds nothing, a failure and a save, were run on the commit before the step too, and the two lists are the same but for finding 5.
- (4) Presses with the sign, its key and Alt, through the browser's own input, in every field the window showed: a test's blocks and its code, the search, the filter, the picker, the Chat, the settings, the forms of a definition, the data editor. The editor of a file that is no test was not reached.
- (5) Four ways to keep one of the buttons, links, cells, rows and items, seventeen ways to ask, and between them the thing moved, taken away, given other words, or its row or the whole page drawn anew. By hand beside them: `until`, `verify`, `if`, adverbs, kinds in a slot, one of a set by its place, a frame, two tabs, an app over a recorded window, the thing in a map, in a loop, and given to a flow as a Button and as data.
- The mends together: the unit tests of `src/snapshot`, `src/steps`, `src/watch`, `src/data`, `src/driver-browser`, `src/lexicon` and `src/template` pass. So do, on Chrome, `held`, `itidentity`, `pastanew`, `drawnanew`, `named`, `keptinside`, `keptvalues`, `keptframes`, `severalthings`, `twopages`, `every` and `flowplaces` of `src/steps`, and `mirror` and `tableshere` of `src/workbench` with the mends of 2 and 7.
