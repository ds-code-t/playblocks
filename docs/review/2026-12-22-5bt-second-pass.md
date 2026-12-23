# Step 5bt: the second pass of step 5bi

Chat `pass-5bt-1222`, 2026-12-22. This chat built none of what it checks. It proves the line of step 5bi (the rest of what pass 5bd found: what a wait counts from, `contains it`, what a test leaves running, looks of a live session, keys of the Workbench) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `02c08258` (the code of `42e23fe0`), on Linux with the installed Chrome (159), Node 22.24, two cores. Findings 1 and 2 were run again at `7e390832` (steps 6b-5, 6c-2, 5bm, 6b-6, 6d-1b and 6c-4 in it) and stand; 4 is of `eea3398bd`, `0ee153d9` and `31ef5e18`. "Older" means that the commit in front of step 5bi does the same. Each put-back was made alone in a scratch copy. The pages are this chat's own. No Mac and no Windows was at hand: their keys are those of the layouts VS Code ships.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards | pass, but **`src/steps/waits.e2e.ts` fails now and then on an unchanged main (finding 1)** |
| the seventeen put-backs | hold: each fails a guard, for the reason the line gives. The page the line stands on, left out of `countArrivals`, is noticed by `src/steps/otherplace.e2e.ts` alone, which the line does not name |
| (2) waits against a model | hold: 314 random lines and 35 special ones, each wait gives its own or says why not, and nothing listens on. **Not clean: a tab that asks as it opens (finding 1)** |
| (3) what a test leaves running | holds for every line, flow, step and log block, in one worker and in two, and no secret is told. **Not clean: a `lock`, `walk` or `works` block (finding 2)** |
| (4) a hundred rows on a session | holds: 39 kinds of change are seen as soon as by a read made anew, and 189 runs over a table that changes press what such a read presses, but for a change that lands between a row's check and its press (83 ms at most, with either) |
| (5) the keys of the commands | hold on 38 layouts, and as twelve of them really send them on Linux. **On a Mac, Alt with a digit takes signs away from a field (finding 3)** |

The line can be struck once findings 1 and 2 have a step. **Finding 1 comes first: it makes a guard fail for every chat that runs it.** Mends of 1 and 2 were tried together, some 45 lines, and work.

## Findings, most important first

### 1. A tab that asks as it opens: its first answers are lost in half the runs

```
click the "Next" Link, then switch to the next Tab, then wait for the "/api/next" Request
```

| Where the new page asks | On main | With the mend |
| --- | --- | --- |
| as it loads | **missed in 32 of 60 runs**, and in 6 of 24 at `7e390832` | 40 of 40 right |
| half a second later | right each time | not asked |

The wait then runs its whole time (30 seconds) and says `nothing brought it once the wait began`, though the answer came after the click. It is case 10 of `what comes at once` in `src/steps/waits.e2e.ts`, which failed in the first run of this pass. Step 5bi promises it (a page that opens beside the line's is heard from its start); before it such a wait missed each time.

The cause: `LineArrivals` in `src/steps/arrivals.ts` hears of the new page by the browser's `page` event, and then listens to that page's `response`. Playwright sends a page's answers only once somebody asks for them, and asking is a message of its own: what came in between is never sent.

Tried in a scratch copy: `listen` asks the browser (`context.on('response')`) beside `context.on('page')`, each answer goes to the page it is of (`r.frame().page()`, which throws for a service worker's), and `Arrivals` listens to its page for downloads alone. In `waits.test.ts` the fake page then has to say its answers on its browser. The guard wants the line ten times over.

### 2. A `lock`, `walk` or `works` block left running acts in the next test (older)

```ts
test('left', async ({ page }) => {
  void lock({ key: 'till' }, async () => {   // no await
    await slow();
    await pb('click the "Add" Button');
  });
});
test('next', async ({ page }) => { … });
```

| Left running | On main | With the mend |
| --- | --- | --- |
| a click in `lock`, `walk` or `works` | **presses "Add" on the page of `next`**, and its record lists the step as its own | refused: `the step at shop.spec.ts:4 did not run: its test "left" was over` |
| a failure in `lock` or `walk` | **`next` fails with its words** (`the code is hunter2`), which nothing masks there, and nothing names `left` | `the step at … failed too late: its test "left" was over` |
| the same in `log`, `step`, `softly`, `attempt`, `verify`, `ensure`, `always`, `repeat`, a flow or a line | refused, the test and the line named | the same |

A listed call says that plain code outside every step, flow, background run and cleanup still acts in the test it finds. These three are not plain code to who writes them: the guide calls a lock a block that holds steps, beside the log block. A lock is also the one most likely to be late, since it may wait for its turn until its test is over.

The cause: the three run what they hold with no scope of the test around it, so nothing says whose it is (`src/steps/lock.ts`, `walk` and `works` in `src/steps/outcome.ts`).

Tried in a scratch copy: one function beside `failedLate` in `src/data/context.ts` runs them in the scope they are called in, and says of what fails late what `failedLate` says. Then all 19 kinds above are refused by name; `lock.test.ts`, the unit tests of `src/data` and `latesteps.e2e.ts` pass.

### 3. On a Mac, a field of the Workbench cannot be given `#`, `€` or `@` by some keyboards (older)

A Mac types its third signs with Alt (Option). Alt with 1 to 4, and Alt+Shift with 1, 3 and 4, are commands, in a field too:

| The keyboard | What the person types | What the window does |
| --- | --- | --- |
| British | `#` (Alt+3), `€` (Alt+2) | **goes to another panel; the sign is not typed** |
| Spanish | `@` (Alt+2), `#` (Alt+3), the bar (Alt+1) | the same |
| Russian | `@`, `#`, `$` (Alt+2 to 4) | the same |
| Polish | `€` (Alt+3) | the same |
| German, French, Italian, US | quotation marks, `™`, `£`, `¢` | the same |

On the British one there is no other key for `#`. Seen in the real window, with the presses sent as a Mac sends them. The step's call says that Alt with a digit runs its command in a field all the same; what it costs is not said there. Alt with a letter is right: `@` by Alt+L on a German Mac is typed.

My recommendation: in a field on a Mac, what Alt types with a digit is what the person types, as with a letter; outside a field the commands stay. The press alone does not tell a Mac from a French Windows (Alt+1 gives `&` there), so it takes the system (`navigator.platform`). Not tried.

### 4. To build: what contains `{{k}}` contains the thing itself, however `k` was kept (older)

**The lead's call, 2026-12-23, for Dan's review (`docs/open-items.md`):**

- What contains `{{k}}` contains the thing itself, always. The rule covers every kept thing, however it was kept, not only a saved one.
- Several kept things (`contains any of {{$all(ks)}}`) are each the thing itself.
- A kept thing that is gone from its own page is found again as the setting `namedFallback` says: by its looks, with a warning, by default. `docs/principles.md` has it so: a fallback is logged.
- On another page, in another worker or in the next test of the same worker, a kept thing is never found by its words: that page never held it, and the same words can be another's. A line there that acts on it or asks about it (`is visible`, `exists`, `is in the 2nd Row`, what contains it) fails, and the message says that the thing belongs to the page of the test that saved it, and that `{{k.text}}` asks for its words. `{{k.query}}` still works.
- `{{run: k}}` is the same kept thing as `{{k}}`, with the same kind: one answer for both.
- A line that means the words says `{{k.text}}`. `"{{k}}"` in quotes is a text, so it means the words too.
- A saved value that is no thing on the page (`save "Ada" as "w"`) is looked for in the words.
- A comparison of values (`{{k}} is "Pick"`) uses the value as it was saved, as today, in any worker.

A "Pick" Button in the 1st Row and in the 2nd, the one of the 2nd kept, and a "Side" Section with the plain word `Pick` in it. Today `contains {{k}}` and `with {{k}}` go by the words of the thing, in whichever way it got its name:

| The line | Today | To be |
| --- | --- | --- |
| `ensure the 1st Row contains {{k}}` | **holds** | fails |
| `ensure the 1st Row does not contain {{k}}` | **fails** | holds |
| `ensure exactly 1 Row contains {{k}}` | **fails: 2 of 3** | holds |
| `ensure the "Side" Section contains {{k}}` | **holds** | fails |
| `ensure the Row with {{k}} contains "Bo"` | **stops: 2 elements match** | holds |
| `if the 1st Row contains {{k}}, …` | **does what follows** | goes past |
| `ensure the 2nd Row contains {{k}}` | holds | holds |
| `ensure the 1st Row contains {{k.text}}` | holds | holds |
| `ensure {{k}} is "Pick"`, `ensure {{k}} contains "Pi"` | hold | hold |
| `ensure {{k}} is in the 2nd Row`, and not in the 1st | right | right |

It is the same after `save the 2nd "Pick" Button as "k"`, `click the 2nd "Pick" Button as "k"`, `ensure the 2nd "Pick" Button is visible as "k"` and `in the 2nd Row, click the "Pick" Button as "k"`, on a page and on a session. The guard wants the ten lines after each of the four, in both.

`as` names the nearest thing before it, so `click the "Pick" Button in the 2nd Row as "k"` keeps the Row and not the Button: a guard has to name the Button, as the four above do.

Where it stands in the code: `HOLDS` in `src/lexicon/stands.ts` leaves `contains` and `with` out of the words after which a reference is the element; `atKept` in `src/steps/named.ts` says that what a thing holds is told by its words; and a plain check goes by the value's text in `src/steps/bind.ts` (`expect: 'contains'`). `contains it` asks for the element since step 5bi. Not tried.

Once the kept Button is gone from its page, and the 1st Row still has one of the same words (kept by its place, `the 2nd "Pick" Button`, for which nothing stands in):

| The line | Today | To be |
| --- | --- | --- |
| `ensure the 1st Row contains {{k}}`, and the "Side" Section | **holds** | fails |
| `ensure no Row contains {{k}}` | **fails: 1 of 2** | holds |
| `if the 1st Row contains {{k}}, …` | **does what follows** | goes past |
| `ensure {{k}} is visible`, `ensure {{k}} is in the 1st Row` | fail | fail |
| `click {{k}}` | stops: `{{k}} is there no more` | the same |
| `ensure {{k}} does not exist` | holds | holds |
| `ensure {{k}} is "Pick"`, `ensure the 1st Row contains {{k.text}}` | hold, by what was saved | hold |

Kept by words that fit another, something stands in. With `save the "Send" Button as "k"`, the button taken away and another "Send" put into the "Side" Section:

| The line | Today | To be, with `namedFallback` at `'warn'` |
| --- | --- | --- |
| `click {{k}}` | presses the new one, with a warning | the same |
| `ensure {{k}} is visible`, `ensure {{k}} is in the "Side" Section` | hold, of the new one | the same |
| `ensure the "Side" Section contains {{k}}` | holds, by the words | holds, by the new one, with the warning |
| `ensure {{k}} does not exist` | **holds, beside the lines above** | not decided |

So what contains `{{k}}` finds it as `click {{k}}` does (`findKept` in `src/steps/named.ts`), and at `'error'` fails as that does. A thing the page has drawn anew, which the identity check still knows, is the thing. That `does not contain {{k}}` holds where nothing is found is this chat's reading: what is not found is in no Row.

Whether a gone thing should fail by default is on Dan's list. This chat recommends it: in the table above `click {{k}}` presses another button and passes. What speaks against it is a page that puts a new button in the place of the old, which the identity check does not know: a test on it works today, and would fail.

A thing saved `to the run`, asked for by another worker on a page of the same markup:

| The line | Today | To be |
| --- | --- | --- |
| `click {{k}}`, `hover over {{k}}` | **works on what fits its description, with a warning** | fails |
| `ensure the 1st Row contains {{k}}` | **holds, by the words** | fails |
| `ensure the Row with {{k}} …` | by the words | fails |
| `ensure {{k}} is visible`, `is in the 2nd Row` | hold | fail |
| `ensure {{k}}'s label is "Pick"` (read now; `{{k.label}}` is what was saved) | holds | fails, as this chat reads it |
| `ensure {{k}} exists` | fails: 0 of 0 | fails, with the message |
| `ensure {{k}} does not exist` | **holds, beside `is visible`** | fails, as this chat reads it: nothing there can tell |
| `ensure {{k}} is "Pick"`, `contains "Pi"`, `is not "Zed"` | hold | hold |
| `log {{k}}`, `save {{k}} as "again"`, `{{k.text}}`, `{{k.type}}` | work | the same |
| `click {{k.query}}` | works | the same: the line itself asks for the description |

Two things to build with it:

- **The next test in the same worker does today what another worker does,** in all 22 lines tried. It counts as another worker, so the guard wants both.
- **Written `{{run: k}}`, the thing loses its type:** `click {{run: k}}` looks for `Element "Pick"` and finds three, and `ensure {{run: k}} is visible` says that `"visible" is a state of elements, not of values`. The guard wants the lines written both ways.

`docs/open-items.md` lists the rule ("Another worker, or the next test of the same worker, does not find a kept thing by its words"). The last test of `src/steps/keptvalues.e2e.ts` is the place for the guard.

### 5. Small points

- **A file that came to another tab is not told.** `click the "Get" Button in the 2nd Tab, then click the "Go" Button, then wait for the Download` waits on the line's own tab, by the rule, and says `nothing brought it`. It could say that one came to the 2nd Tab.
- **What fails between two tests is told as a file that does not load.** Where something left running is refused while no test runs, Playwright skips the next test, and `playblocks test` says `playwright could not load the tests: … the step at … did not run: its test "…" was over`. The words after the colon are right, those before are not, and the test that did not run is not counted.
- **Playwright's own `expect.soft` in a step left running** still fails the next test in its own words. Nothing of PlayBlocks is asked there.
- **A Thai keyboard has no `Ctrl+Y`.** Six of its letters' keys (B, H, J, N, U, Y) type a sign that Unicode calls a mark and no letter, and `names` in `src/workbench/site/keys.js` takes the place of the key for a letter alone (`\p{L}`; with `\p{M}` it would do). `Ctrl+Shift+Z` works there.
- **A page that changes twenty times a second** has its hundred rows in 33 s on a session, as with a read for each (31 s). One that ticks once a second has them in 3.4 s.
- **What the step's guards do not notice:** a line that never stops listening (`ctx.arrivals.stop()` in `runActions`; the unit tests ask the class alone), a look kept for longer than 3 seconds, one kept where the page has a closed shadow root (`stillLooks`), and `it` found again for each member of a set (`foundOnce`), which is only slower.

## What was run

- (1) The seventeen of the line, and nine of this chat's own: a page that opens that nobody hears, the place a phrase says kept from the waits after it, the place that is gone left out of the two checks, `guarded` that asks nothing (these five fail a guard), and the four of finding 5.
- (2) A page whose buttons bring files and answers at once and after 1.2 s, by a click, a double click and a gesture; between them and their waits a check, a condition, a place, a save, a log, a picture, a key, typing, a scroll, a flow that presses and one that does not, a phrase twice; waits by name and for any, with a time and without. On its own, in a flow, twice over, behind an `if`, under a colon and in the 2nd tab. The model gave 207 waits something, 202 a refusal and its reason, and 26 `false`; the listeners were counted before and after each. Twenty more lines did not read, by this chat's wording, and one was cut off by its time limit.
- (3) 27 kinds of line, flow, step, check, block and wait, each begun as its test ends and 0.4 s after, with a test after it that counts what is pressed on its page and reads its record: in one worker and in two. Then 19 blocks with a click or a failure in them. With two workers the next test of the same worker is the one that is told, whichever it is.
- (4) A line that checks one thing sixty times, with a read for each and with the looks kept, while the page changes by a text, a rule written, switched on or adopted, a colour, a fade by a class, an animation and `element.animate`, a value, a tick, the focus, a popover, a cover, a shadow root open and closed, a frame and another site's. Then nine openers over 30 rows, where the eighth press moves the table down, covers it, takes a row out, hides one by a rule, turns the order, changes the cells, draws all anew, renames the buttons or adds a row: at once on the page, and five of these 30 ms later in a frame and in a closed root. And the lines of a hundred rows by `step` on a real session: 2.2 to 4.5 s, and an emptied cell of the 90th row stops the line there.
- (5) 22 Windows and 16 Mac layouts: each shipped key and nine more, in a field and out of one, and each sign the keyboard types, which no command may take. Then real presses on a virtual screen, with the layout set to US, British, German, French, Spanish, Italian, Swedish, Polish, Russian, Greek, Turkish and Dvorak.
- Beyond the line, `contains it` and `with it` in 24 lines, with a thing, a value read and one written, on a page and on a session: right, but that `them` after `click every …` is the last one alone, which step 5bb has. For finding 4, fourteen lines after each of the four ways to keep the thing, and thirteen with the thing gone, drawn anew, or gone with all like it, on both; and 22 lines on a thing saved to the run, in the next test and in another worker, written both ways.
