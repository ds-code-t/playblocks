# Steps 5ao, 5ax, 5ay and 5ba: the second passes

Chat `pass-5be-1222`, 2026-12-22. This chat built none of what it checks. It proves the lines of steps 5ao (the step a failure names and the column a cell is of; whose a page's rows are; what a worker keeps), 5ax (a page given that closes), 5ay (both sides of a check, and what follows a browser) and 5ba (lines side by side inside a step, and a place that has closed) under "Second pass" in `docs/open-items.md`, by running the program as each line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `7df156e5`, for step 5ba and what follows it at `5aa6f56c`, on Linux with the installed Chrome (159), Node 22.24, two cores. The main case of findings 1, 2, 3, 5 and 6 was run again at `b48f270d` (steps 5ar and 5au in it) and stands. "Older" means that the tree before the step does the same. Each put-back was made alone in a scratch copy. The pages are this chat's own, and grids bundled from the real libraries: Material UI's Data Grid 7, AG Grid 37, Ant Design 5, Kendo 18. The app is the recorded window `orders.uia.json`. Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| **5ao, part 1** (1) the guards and the seven put-backs | hold: each fails one |
| (2) real grids, scrolled both ways | Material UI, AG Grid with columns that stay, Ant Design with columns that stay, grouped titles and merged cells: right in some 1,400 lines, in a test and on a session. Not clean: Kendo, and Ant Design once its head stays, where no title names a cell (finding 3) |
| (3) a failure in words met before | 24 ways, on Playwright 1.65 and 1.50: `runs.summary`, `runs.cause`, `runs.window`, the glance and the record name the step that ended the test, with its line. The dashboard does not (finding 8) |
| (4) 3,000 rows | holds: 1.24 s a find, 1.21 before |
| **5ao, part 2** (1) the guards and the five put-backs | hold: each fails one |
| (2) whose a page's rows are | three browsers and two tabs at once, in lines, steps, flows, the background, loops, popups and clean-ups: each of 278 rows a click brings, and each of 272 answers, stands under its step. Not clean: the number of a request (finding 1), another tab of the browser (finding 4) |
| **5ao, part 3** (1) the guards and the two put-backs | the guards pass; the two put-backs pass the e2e file too (finding 9) |
| (2) a hundred tests of 25 kinds in one worker | holds: one page of a hundred stays, and which map holds it is known (small points); the heap stands at 110 MB from the 25th test on |
| **5ax** (1) the guards and the three put-backs | two fail one; the third fails one only since step 5ba |
| (2) a page given and closed, at every phrase | holds: 822 cases, nothing pressed in another page but where the line's own words lead there. One refusal is an error of JavaScript's (finding 5) |
| **5ay** (1) the guards and the eight put-backs | hold: each fails one |
| (2) comparisons made at random | of 510 of values and counts 15 are wrong, all by one cause, the Default Context under a colon (finding 2); with that taken out in a scratch copy, 840 more are right. 500 of two things, late values and kept ones: right |
| (3) every word after a Browser, a Tab, an App and the Default Context | holds: 3,840 lines (40 wordings, 18 verbs and slots, 6 places), 3,022 refused, 299 done as they read, 519 failed since nothing there is so. None dropped |
| **5ba** (1) the guards and the thirteen put-backs | hold: each fails one |
| (2) programs made at random against a model | 14,500 programs, some 50,000 questions: 9 programs differ, 8 of them by one decision (finding 6) |
| (3) on Chrome | holds: 180 programs, 399 presses, 63 of them asked, each naming the model's places; no press on another page |
| (4) what a failed run shows | not clean: one of the places, as if the line had been there (finding 7) |

5ay's line can be struck once finding 2 has a step, 5ba's once 6 and 7 have, 5ax's once 5 has. 5ao's cannot yet: part 1 waits on 3 and 8, part 2 on 1 and 4, part 3 on 9.

To fix first: 1, a wrong address in the file an agent reads first, with a mend of three lines that was tried; then 2 and 3, where a check passes and says something that is not so.

## Findings, most important first

### 1. A request that failed is told with the address of another page's (older)

Two browsers. Alice's page asks for `/pay/alice` and gets a 500; then the test's own page asks for `/ok/own`, which is answered. The test fails later on, and its `diagnosis.md` says:

```
requests that failed or returned an error (1):
  #17 GET http://127.0.0.1:4712/ok/own -> 500 (2 ms)
```

The address is that of the request that worked. Each page counts its requests from 1 (`let ids = 0` in `attach`, `src/watch/watch.ts`), and whoever puts an answer to its request goes by that number, of all the pages of the test: `diagnose` in the same file takes the last request of that number. By the code, a session's glance (`src/agent/glance.ts`) and `net.get`, whose kept answers one page writes over the other's, do the same; those two were not run. The step the row stands under is right.

It needs no two at once: any test with a second tab, a popup or a second browser has it.

Tried in a scratch copy: one count for the whole watch (`#ids`). Then the line above names `/pay/alice`, each of 316 rows of answers in eight tests is of the request with its number, and the unit tests of `src/watch` pass. A guard wants two pages whose requests have the same number.

### 2. Under a colon in a Row, the Default Context has nothing in it, so `does not equal` always holds (older)

```
in the 2nd Row:                                       the row says Bo, 5
```

| A step under it | |
| --- | --- |
| `ensure the 1st Cell text equals "Bo"` | holds |
| `in the Default Context, ensure the 1st Cell text equals "Bo"` | holds: it is that row |
| `ensure the 1st Cell text in the Default Context equals "Bo"` | **fails**: `no Cell was found` |
| `save the 1st Cell text in the Default Context as "v"` | **fails**: `nothing was found` |
| `ensure the 1st Cell text equals the 1st Cell text in the Default Context` | **fails**: `it holds for 0 of 1; it is "Bo"` |
| `ensure the 1st Cell text does not equal the 1st Cell text in the Default Context` | **holds** |
| `ensure the 1st Cell text does not contain the 1st Cell text in the Default Context` | **holds** |
| `in the "Alice" Browser, ensure the 1st Cell text does not equal the 1st Cell text in the Default Context` | holds, whatever the two say |
| `ensure the 1st Cell in the Default Context is visible`, `click the "Open" Button in the Default Context` | right |

So for `for the 2nd Row:`, a Row in another browser and one in the app. Under `in the "Alice" Browser:` all are right.

The cause: `described` in `src/steps/bind.ts` leaves `in the Default Context` on the thing as a filter too, so that it is looked for on the whole page and not in the Main Area. Where a colon has led into a Row, that Row is the Default Context, and the filter asks for a whole page inside it, which is not there. Tried in a scratch copy: with no such filter every line of the table is right, and so are the 840 random comparisons. What the filter is there for (the Main Area) then needs another way of saying it, for the case where the line started on a whole page.

### 3. Where a table's head stays in a table of its own, no title names a cell (older)

Ant Design draws a table with a height (`scroll={{ y: 260 }}`) as two, the titles in one and the rows in another that scrolls under it; Kendo's grid always does. With 30 rows in sight:

| Line | Ant Design | Kendo |
| --- | --- | --- |
| `ensure no "Town" Cell exists` | **holds** | **holds** |
| `save every "Town" Cell text as "v"` | an empty list | an empty list |
| `save the 3rd "Town" Cell text as "v"`, `in the Row containing "Ada-103", save the "Town" Cell text as "v"` | nothing was found | nothing was found |
| `if the Cell containing "Rome-103" is in the "Town" Column, …` | right | **no** |
| of 32 lines at each place it is scrolled to, wrong | 26 to 27 | 31 |

Of the other grids a line or two of the 32 is wrong at most, by the small points below, but for Ant Design from right to left (there too). The line of the step names both grids, so this is no kind of table that was left out on purpose. Two causes, each seen by a trial:

- **What a table is.** `src/snapshot/columns.ts` takes the nearest `table` round a title, and asks there alone. In Kendo that is a `table` with `role="presentation"`: the element that says it is a grid, with each cell's `aria-colindex`, stands round both. In Ant Design nothing says that the two are one, but the first holds titles and no rows, the second rows and no titles, in one box.
- **A title that is scrolled away.** The box round the head cuts it off (`overflow: hidden`) and only the page moves it, so a title beyond the edge counts as out of reach and names nothing, though its column comes with the body.

With the first alone mended in a scratch copy (a `presentation` table is none; a head and a body in one box are one table), 10 to 15 of the 32 are left, all of them columns whose title is cut off. The unit tests of `src/snapshot` that ask of tables pass.

### 4. What a tab writes stands under a step in another tab of its browser (the call is new)

The call says that a page no step is on has none, and its rows stand under the test itself. The 1st tab writes a line every 100 ms while steps click in the 2nd: 14 of its 16 lines stand under those clicks. With two tabs worked on at once by two rows of lines, 33 of 318 lines that a page wrote after its answer came stand under the other tab's step, and 2 of 640 rows that a click itself brought.

With another browser it is right. The cause: `stepOn` in `src/steps/watching.ts` gives a page with no step on it the one that is in its browser, meant for a popup, and any other tab is taken for one. My recommendation: that rule only for a page that another opened and that no step has gone to.

### 5. The title and the address, where there is no page to read them off (older)

`ensure the title is "Main"`, `save the title as "t"`, `if the title is "Main", …`, `log the title` and `save the url as "u"` stop with `Cannot read properties of undefined (reading 'url')`:

- where the page the step was given is closed (any other line says `the page this step was given is closed`);
- where the line could be in two tabs or two browsers (any other line says which);
- where no browser is open (any other line says `there is no browser to act in`).

The cause: what a thing outside the page is read off (`outsideOf` in `pageEvaluator`, `src/steps/run.ts`) asks the surface where it is with no page there. The refusal is `noBrowser`, asked for first.

### 6. The tab of a browser that only one of two lines was in is taken for sure (step 5ak's)

```ts
await Promise.all([pb('in the 2nd Browser, switch to the 2nd Tab'), pb('click the "Save" Button')]);
await pb('click the "Save" Button in the 2nd Browser');
```

Where a line of the test had opened that browser (`open a new Browser as "Al"`), the last line is asked: `the 2nd Tab or the 1st Tab`. Where the test's own code had, and no line has gone to it, it presses in the 2nd tab and passes. So the same lines are asked or not by who opened the browser.

It is a decision: `focus.test.ts` says that the tab of a browser that one of them alone was in is where that one left it (`goneIn` in `src/steps/focus.ts`). No call lists it, and it stands against "asked, never guessed". From it too: after a call given the 3rd tab whose steps went to the 2nd beside another line, the refusal names `the 2nd Tab or the 3rd Tab`, where the steps around were never in the 3rd. Tried: a browser nobody has gone to is in its first tab. Then 8 of the 9 programs are right, and that one line of the unit test fails. For Dan: which of the two.

The 9th is asked though nothing leaves a doubt: `[switch to the 3rd Tab | close a Browser]`, then `[switch to the "Bob" Browser | a call given Bob's 2nd tab, in which two lines run at once]`. The tab that was in doubt before counts as moved by the call.

### 7. What a failed run shows where the line was in no one place

| The failure | `glance --run` |
| --- | --- |
| `this line could be in the 2nd Tab or the 1st Tab`, two browsers alike | `page: One, step 4 click the "Save" Button`, with that page's button |
| `the page this step was given is closed` | `page: One (new page, from "Given"), step 3 …`, and `runs.cause` says `another page since step 2: "One"` |

The step was on none of them, and in the second it never went to One. The error says so, the tools do not. My recommendation: a page kept of such a failure is told as that (`the test was in one of 2 places; this is the 1st Tab`; `the page is closed; this is the test's own`), and `runs.cause` leaves out a page the step was not on.

### 8. The dashboard marks each step that failed alike

A run of `caught, then failed` shows two steps in red, `failed ensure the "Paid" Heading is visible`, one of which the test had caught. The error's line stands under both. Which step ended the test is in the log (`failed` of the first row), and the four tools read it there. A word at that step would do.

### 9. What the guards miss

- **A module loaded from inside a test, and a trace's page that is never let go** (step 5ao, part 3). With `later` in `src/registry/lazy.ts` calling its loader as it is, and with `letLoose` in `src/steps/recording.ts` dropping nothing, `src/steps/workermemory.e2e.ts` passes, here and at the step's own commit. The first is caught by `lazy.test.ts`; the second by nothing. The 14 kinds of lines of that file load nothing late: with a database call among them, one more page stays with the first put back. And the file does not look at the test before the last, which is the one the second keeps.
- **A page given that a step in the steps leaves and comes back to** (step 5ax): with `after` dropping it, both guards of the line pass at `7df156e5`. Since step 5ba `focus.test.ts` fails.

### 10. Small points

- **`pb.test` hides why a line is refused:** asked of a check behind `in the "Alice" Browser`, one side in the app and the other with no place, it says that it cannot read the line with an `ensure` of its own put in front of it (`"in" cannot stand here`). `pb` says of the same line that one side says where it is and the other does not.
- **The last test that typed a secret stays in the worker,** page and all, until another types one: `followed` in `src/template/typed.ts` holds its scope. It is one, however many tests there are.
- **Under grouped titles a cell has two Column Headers:** `save the Column Header of the 2nd "Town" Cell` says that 2 match, Town and the group over it.
- **AG Grid's title behind a column that stays** is refused as covered (`a person would wait for it to go, or close it`), where scrolling the rows brings it out.
- **Ant Design's table on a page that reads from right to left,** with nothing told to the library: at its beginning the columns beyond the window's left edge are out of reach (14 of 32 lines); scrolled once, all are right. Plain tables made to look the same are right, and the cause was not found. Older.
- **A click that closes its own window** fails 1 time in 40 (`Target page, context or browser has been closed`), as Playwright's own does.

## What was run

### Step 5ao

- Part 1. (1) Put back alone: the seven of the line. (2) 14 grids, nine columns of 30 rows, at the beginning, in the middle and at the end: each column's 3rd cell, all its cells, their number, a cell in its row six ways, as a Column four ways, a title of a cell, two clicks; what stands in the page read before and after each line, since some grids draw their rows anew. From right to left too. (3) 24 tests: `.catch`, `rejects`, a loop, `toPass`, an error thrown on, a helper, `verify`, a flow run twice and in a flow, steps of both kinds, a colon, two at once, hooks before and after, what is left to the test's end. (4) Three rounds of each tree in turns, four finds each.
- Part 2. (1) Put back alone: the five of the line. (2) Eight tests with pages that write down and ask for a number of their own, answered after 0 to 700 ms, on two servers; then eight tests of two tabs at once.
- Part 3. (1) Put back alone: the two of the line, twice here and once at the step's own commit. (2) 25 kinds: the app twice, a database call, a request, tabs, browsers, flows, the background, names, a secret, files, a download, a dialog, pictures, `whenever`, steps at once, and a fixture that drops a file into each test. Twice, and 75 and 25 of them again with the pages counted after a wait and the heap searched for who holds them. A live session was not among them.

### Step 5ax

- (1) Put back alone: the three of the line, at `7df156e5` and two of them as step 5ba has them.
- (2) A tab of the test's context, one of another and a popup; closed before, by the page, by the test's code and by the line's words; a line, a colon, a step, a flow run by a line, a flow given the page, `pb.test`; 14 kinds of phrases after it, and 34 more once.

### Step 5ay

- (1) Put back alone: the eight of the line, the unit file's in two places.
- (2) Openers to a row, a tab, another browser, the app and two of them; the same, the Default Context, three tabs and the app on either side; texts, numbers, counts and a field's value; seven comparisons; as a check, a condition, `pb.test` and under a colon. What the pages hold was read by plain Playwright. Then `is`, `is not` and four place words between two things, and 13 lines with either side changing after 600 ms.
- (3) Each line held against the same line without the words, the pages writing down what touches them.

### Step 5ba

- (1) Put back alone: the thirteen of the line. For `where it lays stay alone`, leaving out what the steps around it have none of.
- (2) Three deep, some four: lines that go to a browser, a tab and the app, ask, wait and close; steps, flows, loops, colons, calls given a page, the background, two and three at once. The model keeps one world for each way the lines at once may be followed.
- (3) 70 programs two deep and 110 three deep, in three browsers of three tabs and the app, each page counting its presses. One press met its browser as it closed, as the program had it.
- (4) Two tabs, two browsers, the same in a step, and a given page that is closed.
