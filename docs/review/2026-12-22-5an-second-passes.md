# Step 5an: the second pass of step 5y

Chat `pass-5an-1222`, 2026-12-22. This chat built none of what it checks. It proves the line of step 5y (a line in another browser, tab or app, and a trigger there) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `b479a26f` (steps 5af, 5ah, 5aj and 6a.3 in it), on Linux with the installed Chrome, Node 22.24, two cores. While the pass ran, steps 5ag, 5ak, 5z and 5am landed: the triggers, the states, the tabs and 741 comparisons were run again at `2c1246c7` (5ak and 5z in it), and each finding at `95777f44` (5am in it). "Before" step 5y is `986f04bc^`, built and run beside it. Each put-back was made alone in a scratch copy. The pages are this chat's own, served from this machine: the test's own browser with the tabs Main and Tabby, "Alice" with the tabs Alice and Altwo, a frame of another site in each, and the recorded window `orders.uia.json` as the app. Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the seven put-backs | the guards pass, and six put-backs fail theirs. The seventh, a loop's new pass that keeps the branches it took, fails nothing, with 170 more lines made at random either (finding 5) |
| (2) every verb, state and comparing word, the place behind, in front and inside | holds for 575 pairs of a line on pages and 42 lines in the app, each written four ways, but where words follow the place (finding 3), and for a set (`all of`), which step 5am mended while this ran |
| (3) two values in two places, both ways round | not clean: the second side is looked for from where the first one led, so some checks cannot fail (finding 2). What comes late over there is waited for, and the browser in front stays |
| (4) `whenever` lines, and a page given to a call | every kind acts on the page it fired on, and the test is back each time. Not clean: a signal in the other browser is not seen (finding 4), and since step 5ak a given page that closes halfway sends the line to the test's own page (finding 1) |
| (5) on a live session | holds over the command line and MCP, for a browser and for an app: 58 lines that lead away are refused, 15 that stay are done. `switch to` and `close` have other wordings (small points) |

The line cannot be struck. Finding 1 comes first: a step presses in the wrong browser and passes. Step 5ak brought it, and it is step 5ax's to mend. Finding 2 is what step 5y left open: checks that hold whatever the pages show. Findings 3 and 4 were so before it. Findings 2 to 5 are in no step of the plan.

Before step 5y the same tests ended in the wrong browser: after `pb(line, { page })` every later step was in the given page. That is gone in every case tried.

## Findings, most important first

### 1. A line whose given page closes halfway goes on in the test's own page, and passes

```ts
const other = await (await browser.newContext()).newPage();
setTimeout(() => other.close(), 400);
await pb('wait for 1 second, then click the "Mark" Button', { page: other });
```

The line holds, and the test's own page gets the press. It is so each time where the given page is the last of its browser, closed by itself or with its context. With a second tab beside it, or with a tab of the test's own browser given, the line fails and presses nothing, as all of them did at `b479a26f`.

The cause: step 5ak's `pagePlace` (`src/steps/session.ts`) lays the given page's browser over the place the test is in, `withBrowser(focusHere(info), s)`. A browser that closes leaves the one before it in focus (`browserOf` in `src/steps/focus.ts`), and that one is the test's.

My recommendation: the place a call is given holds that browser alone, so nothing stands behind it, and the line fails saying that its page was closed. A case in `twopages.e2e.ts`, where the pages are closed after their call and never during it.

### 2. The second side of a check is looked for from where the first side led

The own browser is in front, with Tabby as its 2nd Tab; Altwo is Alice's 2nd Tab.

| The line | What is so | The answer |
| --- | --- | --- |
| `in the "Alice" Browser, ensure the title in the Default Context equals the title` | `Main` and `Alice` | **holds** |
| `for every Row, ensure the 1st Cell text in the Default Context equals the 1st Cell text` | so for the first row alone | **holds** |
| `ensure the title in the "Altwo" Tab in the "Alice" Browser equals the title in the "Alice" Browser` | `Altwo` and `Alice` | **holds** |
| `ensure the title in the "Altwo" Tab in the "Alice" Browser equals the title in the 2nd Tab` | `Altwo` and `Tabby` | **holds** |
| `ensure the title in the "Alice" Browser does not equal the title in the other Browser` | one title, twice | **holds** |
| `ensure the 1st Cell in the "Alice" Browser is the 1st Cell` | nothing says that both are in one place | **holds** |
| `ensure the title in the "Alice" Browser does not equal the title in the "Tabby" Tab` | `Alice` and `Tabby` | fails: `no tab titled "Tabby"` |

Written the other way round, the first five fail and the last one holds, as they should, and the sixth is refused as step 5y's call says. In the first five a thing is compared with itself or with a page nobody meant, so the check says nothing about the pages and passes. Of 741 comparisons made at random 16 gave a wrong answer, each of this kind.

The cause: `inItsPlace` (`src/steps/run.ts`) goes where the first side says and runs the whole phrase from there, and `evaluatorIn` leads on from that place. A value with no place of its own is read there too; the refusal that step 5y made for it (`one side says where it is and the other does not`) leaves out the Default Context, and `is the …` is refused only where the second side has the place (`settlePlaces` in `src/steps/bind.ts`).

My recommendation: every place in a check is told from where the line is, whichever side says it, and only then does the phrase go to its own. The second side with no place, beside a first one in the Default Context, is read where the line is: nothing else can be meant, since that is why the first one says it. `is the …` with the place on the first side alone is refused as the other way round is.

### 3. What follows the Browser, the Tab or the App is taken for its own, and lost

| The line, from the test's own page | What it does |
| --- | --- |
| `save the 1st Cell in the "Alice" Browser in the 2nd Row as "v"` | saves the cell of **her first row** |
| `click the 1st "Open" Button in the "Alice" Browser in the 2nd Row` | presses the button of **her first row**, and passes |
| `… in the "Alice" Browser near the "Kim" Cell` | fails: looks for Kim on the test's own page |
| `click the Row in the "Orders" App containing "Milk"` | fails: `Cannot read properties of undefined (reading 'split')` |
| `… in the "Alice" Browser that is in the 2nd Row` | fails: `Cannot destructure property 'filters' …` |

The place is looked for on the test's own page, before the line goes to Alice, and then forgotten; where the own page has none such, the line fails for that. `check` passes the first three, and says the same two sentences of the others. The same words with the place last (`in the 2nd Row in the "Alice" Browser`), or joined by `and`, are right. Before step 5y the row was dropped without a word, and `containing "20"` gave `unknown user "20"`.

The cause: the grammar gives a filter to the noun in front of it, here the Browser, and `leadsOf` (`src/steps/bind.ts`) makes a context to go to out of each of a Browser's filters. In front of a line the same is refused (`a step takes a Browser by its name or its place alone`).

My recommendation: refuse it here too, with the order that reads: `the "Alice" Browser is in no Row: say the Row first (in the 2nd Row in the "Alice" Browser)`. The one filter a Tab takes is its Browser. A Browser and an App take none.

### 4. A signal that shows in the browser a line went to is not seen

```ts
await pb('whenever the "something-went-wrong" signal shows, fail the test with "broken"', async () => {
  await pb('in the "Alice" Browser, click the "Break" Button');
  await pb('ensure the "Go" Button in the "Alice" Browser is visible');
});
```

Alice's page says "Something went wrong", and nothing fires, at this step or the next. Under `in the "Alice" Browser:` it does, and so it does with a page given to the call. A load or a new address there is seen both ways. It is so before step 5y too.

The cause: signals are looked at when a step ends (`point !== 'step'` in `src/steps/triggers.ts`), and by then the line is back. My recommendation: a step's end looks at each page its phrases were on. The line's own explanation (`when.signal` in `src/backbone/definitions.ts`) says "checked live after each step", and names no page that is left out.

### 5. The log view still puts an `if`'s answer on another `if`, in a loop

For `for every Row, if the Cell is "Ada", log "a", if the Cell is not "Ada", log "b"` over Ada, Bo and Cy the first `if` held once in three and the second was asked once and did not hold. The blocks show `held 1 of 1` and `held 0 of 3`. Of 340 lines made at random three were wrong, each a loop with two conditions where the words of one are all in the other. The guard's 70 lines hold none.

The cause: `find` in `src/workbench/site/look.js` matches an answer to its phrase by their words, a set that is part of another counts as fully alike, and of two alike it takes the last one met. The runner knows which phrase of the line it does (`phrasePos` in `src/steps/run.ts`). My recommendation: the record's phrase says its number, and the view matches nothing by words.

With that the line that forgets the branches of the pass before (`taken.delete`) needs no guard: today it can be taken out and no test notices.

### 6. Small points

- **A page that is closed before it is given becomes a browser of the test for good.** The call fails, and `the last Browser` and `the 3rd Browser` lead to the dead one from then on: `sessionWith` listens for a close that has been. A browser that a step opened and the test's own code closes stays in the list too, and in front: each line after it fails.
- **Each of them fails with** `reading this page in the page (no DevTools in this browser) needs the level page, and the level in force here is isolated`. It should say that the page is closed. Pass 5ai has the same (its finding 9, step 5at's).
- **`whenever the page changes` misses the first change** on each page: what a click changes is not seen where the trigger has not looked at the page before, the test's own at the first step included. A load and a new address are told from the phrase's start (`seenPage`), a change is not.
- **`pb.test` hides why a line is refused:** `in the "Tabby" Tab, ensure the 1st Cell text in the "Alice" Browser equals the 1st Cell text` gives `cannot read "ensure in the "Tabby" Tab, ensure …"`, where `pb` gives the reason and the way out.
- **The mouse stays down over there:** `press the mouse on the "Go" Button in the "Alice" Browser, then release the mouse` lets go in the test's own browser, where nothing was pressed. The call says that a phrase's place holds for that phrase alone; `accept the Dialog` and `wait for the Download` in the same position go to the browser of the phrase before.
- **On a live session of a page** `switch to the "Alice" Browser` and `close the Browser` say `is not a step inside an app`. The other lines that lead away have one wording.

Seen on the way, with no other browser in it, each in no step:

- **A check against something that is not there holds with `not`:** `ensure the 1st Cell text does not equal the "Nope" Cell text`, here and in Alice's. So does one against a page that is still blank. A thing that is checked has to be there; what it is held against does not.
- **`alphabetically` between two values of a page is refused, with itself as the advice:** `ensure the 1st Cell text is alphabetically less than the 2nd Heading text` says that `"Ada" has none` and that `alphabetically orders text by its letters`. With the second side written out it works.
- **A text of a page that looks like a number is a length:** `ensure the "Name" Textbox value is shorter than the 2nd Cell text`, with `nm` and `10`, holds: shorter than ten letters.
- **`between` takes no value of a page:** `is between 5 and the 2nd Cell number` reads and says `"between" does not compare values`. With a place behind it, it does not read.

## Told while the pass ran

- To step 5am: `click all of the "Open" Buttons in the "Alice" Browser` (also `2 of`, `none of`, a group in brackets, `it`) pressed every Open button of the test's **own** page and passed, before step 5y too. It is right at `95777f44`, with a test of a browser and a tab.
- To step 6b-3a: `enter the 1st Cell text into the "Name" Textbox` presses the field, types nothing and passes, and `track the title under "k"` keeps nothing. Its build reads both, with a place too, and holds them in a test of its own; it is not on main yet.
- To the lead: finding 1, step 5ax's since.
- Mended by step 5ak, so no finding: a phrase whose place was a tab of another browser (`click … in the "Altwo" Tab in the "Alice" Browser`) left that tab in front there, and each later `in the "Alice" Browser` was on it. 43 of 316 state checks were wrong for it at `b479a26f`, none at `2c1246c7`.
- Mended by step 5z: `ensure the 2nd Row contains the 1st Cell text in the "Alice" Browser` held whatever stood there.

## What was run

- (1) The two unit files, `otherplace.e2e.ts` and `runbranches.e2e.ts`. Put back alone: a given page taken for the test's own, one page for all in `seenPage`, the evaluator of the page in front in `evaluatorIn`, `partOfLine` without the mode word, the start of the line taken when it is led away: each fails the first file. `reached` always true fails the second. The pass that keeps its branches fails neither; asked again with 170 more lines.
- (2) 84 lines with the verbs that act on a thing, save, wait, loop or ask, 26 of them with a place, a row or a set inside the description, each with three to eleven places (the 2nd, the other and the "Alice" Browser, the "Tabby", 2nd, other and last Tab, a Window, a tab of the other browser, the Default Context, the frame): 575 pairs, `in …,` in front against the place behind. Held against each other: the answer, the value saved, every event and field of all four pages and their frames, and the page in front afterwards. 53 claims (28 states, the how-many words, two place words) in six places, each as a check, in front, in a condition and from inside a row, against what the page is; `alike`, `running` and the others that no page has were left out. The app: 42 lines in front, behind, from a row of the page and from Alice's.
- (3) 772 comparisons made at random at `b479a26f` and 741 at `2c1246c7`, read by plain Playwright beside: ten values, 22 comparing words, a place on either side or both, from the page, a row, Alice's, a tab; as a check, a condition and `pb.test`. By hand 57 more (lists, counts, `between`, money, options, a frame over there, what does not exist), and eleven where the value comes 0.7 seconds late, over there or here.
- (4) 31 steps that go between five pages, under `whenever` a step starts and ends, a phrase starts and ends, the page loads, the address changes, with each page visited before and not; the trigger's step presses a button that tells the server which page it is on. The page changes, is blocked, a signal, a timer, a step that takes too long and a loop, over the same browsers. A page of another tab, of another browser and of a context of the test's own, closed before, during and after the call.
- (5) 61 lines on a page's session, each over `npx playblocks step` and over MCP, and 18 on the app's (four of the first do not read, or say nothing to save).
