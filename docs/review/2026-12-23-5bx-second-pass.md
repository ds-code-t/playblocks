# Step 5bx: the second pass

Chat `pass-5dl-1223`, 2026-12-23. This chat built none of what it checks. It proves the line of step 5bx (a kept thing taken for another) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `27c8d382`, on Linux with Chrome 159, Node 22.24, two cores. The guards and the main case of each finding were run again at `0d35f97d` (steps 5ct, 5cg, 6a.8's first part and 5cz in it) and stand. "Older" means that the commit in front of the step (`e4310228^`) does the same, "new" that the step brought it. Each put-back was made alone in a scratch copy.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the put-backs | hold: both browser files and the five unit files pass, on both trees. 37 put-backs, 36 noticed (small points) |
| (2) things that give way to the next | where the page draws them **anew**: 1,320 random pages, ten kinds of thing, up to 29 ways to lead to one, a test and a session, 420 of them in a frame. No press on a thing its line did not name, but where a call says so (8), in a row named by its place (3) and in a section inside another (5). None is lost but where a call says so, where it is kept by its place (6), or by a small point. **Where the page writes the next one into the same element, every press lands on it (1)** |
| (3) real routers | React Router 7.18, Vue Router 5.7 and Angular 22, 19 shapes of page: one section for each page, as a person counts, but where the page is two with no box of its own round them (`docs/open-items.md`, "Found by step 5bx"). **Not clean: a menu answers to the page's name (7)** |
| (4) a page that draws itself anew 0 to 400 ms after each press | 410 lines, 15 gestures: nothing is pressed or typed twice, and what waited out its time before the step does not. **Not clean: a text typed in part passes, and a drag on a session waits 30 s (4)** |
| (5) histories against a model | 196 histories, 1,568 questions of the past. **One history is answered wrongly, new with the step (2)** |
| (6) 2,000 rows | as before on a page and on a session. In Node, taking them 1.7 s for 1.4 s, finding 400 again 7.5 s for 6.7 s |

To fix first: 1 and 2, then 3 to 5, each a line that passes wrongly. 1 and 2 were sent to the lead as they were found.

Mends of 1, 2, 3, 5 and 6 were tried together in a scratch copy, one of 7 alone. What passes with them is at the end of the page.

## Findings, most important first

### 1. Urgent: the next one is written into the same element, and is taken for it (older)

The step tells a thing from the next where the page draws it anew. React, Vue and Angular do not, where one component shows another order, which is how anybody writes it:

```jsx
<Route path="/orders/:id" element={<Order />} />     // the page of the next order
<Card><h2>Order {queue[0].id}</h2> … </Card>         // the first of a queue, in a card or a dialog
{orders.map((o, i) => <tr key={i}> … </tr>)}         // a list keyed by its index
```

`in the "Order 12" Section, click the "Approve" Button, then click the "Approve" Button` **approves 12, then 13, and passes.**

| Tried on React 19, Vue 3.5 and Angular 22 | Lands on the next order, and passes |
| --- | --- |
| a page of the router, a card, a dialog, a row and a list item with no key: in front of the line, `… in the Card containing "Order 12", then click it`, and kept under a name (`click the "Note" Button in {{o}}`), on a page and on a session | **162 of 162** |
| the same with a key for each row | 0 of 36 |
| a dialog and a card of Material UI 9 and of Ant Design 6 | **42 of 42** |
| the same two libraries with a dialog for each order, or a table whose rows have keys | 0 of 36 |

The cause: `sameOf` in `src/snapshot/same.ts` takes the live element before any word of it is asked, and so do the first lines of `resolvePin` in `src/steps/pagequery.ts`. Step 5bg's call allows it (one that stays on the page while its words change goes on, a wizard), and a state that changes in place needs it (`Open` that becomes `Closed`).

Tried, a narrow rule: an element that stays is another once **every** text it had, less its controls', says something else now: of a row, those no other row had; one text alone counts only where it is a heading. A text that is gone and not another (a cell that becomes a field, a page that loads) says nothing. Then 152 of the 162 stop in one run and 161 in another, and all 42 of the two libraries. Those left are on a session, where the press falls into the moment the page is written: the pin takes its words from the page then, not from the frame it was found in. Of 18 lines over a thing that changes in place, 17 go on as they do now: a state, a count, a name edited in its row, a heading that follows a field, a panel that folds, a page that loads.

Two things are left for a call:

- **The 18th, a wizard told by its first step, stops:** `in the "Step 1" Dialog, click the "Next" Button, then click the "Next" Button`. `in the Dialog, …` goes on. My recommendation: take it. The line named a dialog that is there no more, and says so.
- **Where one text stays, it is still taken for the same one:** `In stock | Pears` that becomes `In stock | Plums` looks just as `Open | Pears` that becomes `Closed | Pears`. My recommendation: leave that, since the second is far more common.

### 2. Urgent: a row that said it is told not to have (new)

Two orders of one customer, both in the table all the while, drawn anew with no key:

| | #101 | #102 |
| --- | --- | --- |
| first | `Ann, #101, Idle` | `Ann, #102, Done` |
| then | `Ann, #101, Done` | `Ann, #102, Idle` |
| now | `Ann, #101, Failed` | `Ann, #102, Idle` |

After `save the Row containing "#101" as "r"`, `in the last minute, ensure the "Idle" Cell in {{r}} was not visible` **holds**, and `was visible` fails with `no`. Before the step both said `cannot tell which was Row …`. In the model it is one history of the 196, 2 of its 8 questions.

The cause: `isAnother` and `became` in `src/steps/stoodas.ts` follow a row from page to page by what it is called there. Where two share a name, that is the first words that tell them apart, here the state, since a text with no letters (`#101`) counts last. So #101 is followed into #102, and that is taken for proof that the two are two.

Tried: there, each text that tells a row from the others is part of what it is called, one with no letters too (three calls of `whoIs`). Then both lines say `cannot tell` again, `pastanew.e2e.ts` and `stoodas.test.ts` pass, and 60 of the histories with names alike, asked again, give no wrong answer.

### 3. A row named by its place is the next one with the same first word (older)

A table of two or three rows whose first column tells each from the others: a date, a state, a kind.

| Before | Once OK of the 1st was pressed |
| --- | --- |
| `12 Dec, Pears` and `13 Dec, Figs` | `13 Dec, Figs` and `12 Dec, Plums` |

`in the 1st Row, click the "OK" Button, then click the "Note" Button` presses Plums' Note, and passes. So do `click the "OK" Button in the 1st Row, then click it`, a row kept by its place, and `click the 1st "OK" Button, then click it`: 32 of 32 lines over four such tables, on a page and on a session.

The step's second call sees the same danger where a line says words (`nothing says which of the two is its name`, so both have to be there). A line that says a place alone goes by the first words. Tried in `memberCalled`: there too, each word of it that tells every row apart has to be there. Then 24 of the 32 stop; the last form, which names no row, is as before. The price is the one of that call: in a table where every row has another state, a row whose state changes is lost, if it is drawn anew with no key.

### 4. What a page draws away while it is filled in passes, half typed (older)

The page draws itself anew once, 0 to 400 ms after the press of the line before, as one written with `innerHTML` does. The next line fills in a field meanwhile, and passes:

| Of 40 lines each | Passes with a part of it, or nothing, in the field |
| --- | --- |
| `enter "hello there" into …` | 4 (`he`, nothing) |
| `set the "Remark" Textbox … to "hello there"` | 3 (`hello t`, nothing) |
| `paste …` | 1 |
| `set the "Due" Date Box … to "2026-12-24"` | 1 on main; `0020-12-24` in 2 of 40 on the step's own tree. 11 more stop and say why |
| `drag the … Drag Handle … to …` | 3, dropped nowhere |

These are of main with step 5ct in it, which reads a text back where the page hears its keys. The date knows of this (`the page took the field away before its day was typed`), but not where its last part goes. My recommendation: after a text, a paste, a date and a drop, ask whether the element that was given the input is the one that stands there now; where it is not and the field does not say the text, fill in the one that stands there, once, or stop as the date does.

**On a session a drag waits 30 seconds** where its element is drawn away, whatever time the step has: 4 of 18 on main, `locator.boundingBox: Timeout 30000ms exceeded`. `drag` of `BrowserDriver` (`src/driver-browser/driver.ts`) gives neither its `boundingBox` nor its scroll the step's time, and two elements are not followed as one is (`nodes.length === 1` in `src/steps/driveradapter.ts`).

### 5. A section inside a form, an aside or a labelled region is the box round it (older)

The step mended it for the page's main part alone. With `<section><h2>Pears</h2> … </section>` in it, `the Section containing "Pears"` is

| In | |
| --- | --- |
| `<main>`, another `<section>` with no label | the section |
| `<section aria-label="Work">`, `<form>`, `<aside>`, `<fieldset>` | **the box round it** |

So `in the Section containing "Pears", click the "OK" Button, then click the "Note" Button` presses in the next section that comes there, and passes, since the box round it stays. It is the case of `docs/open-items.md`, "Found by step 5bx", which no step has.

Tried in `matchDescription`: where the words head a section inside another, that one is meant, whatever the other is. All 14 cases are right then, and the 172 unit tests of `src/snapshot` with the two of the step pass.

### 6. What is kept by its place is not waited for while the page loads (older)

A press shows `Loading` for 700 ms, then the same rows with the same keys. The step has 4 seconds.

| | |
| --- | --- |
| `save the Row containing "Bo" as "d"`, then `click the "OK" Button in {{d}}`, `click the "Note" Button in {{d}}` | waits, and goes on |
| `save the 2nd Row as "d"`, and the same two lines | **stops at once:** `{{d}} is there no more` |
| `in the 2nd Row, click …, then click …` | waits, and goes on |

12 of 50 lines, with a key and without. `findKept` in `src/steps/named.ts` asks once and stops where the words say a place alone. Tried: it asks again until the step's time is up. All 50 go on then. What is gone for good stops a little later than now, as every other kept thing does.

### 7. A menu whose first link says the page's name is that Section (older)

`<nav><a>Pears</a><a>Plums</a></nav>` above the page Pears: `in the "Pears" Section, …` stops with `2 elements match Section "Pears"`, in all 19 router apps, with `<nav aria-label="Pages">` too. A page called as the first link of its menu is as common as a start page. The page Plums, the second link, is found.

`linkedName` in `src/snapshot/wordsfirst.ts` takes any text at the top of a container for its heading, a link's too. The key book has the rule already (`What a button is called names no box`). Tried: no text of a link or a button. Then all 19 are right, and the 186 unit tests of `src/snapshot` and `src/element-types` pass; an aside that begins with a link, and a footer that is one link and nothing more, are still called by it, by two other rules. Step 5cu is at work on that function.

### 8. A call to go over: one test id for every card

`<div class="card" data-testid="product-card">`, one at a time on the page: `in the Card containing "Pears", click the "OK" Button, then click the "OK" Button` presses OK of Plums, and passes. The step's seventh call says so: `A test id on a box still says which box it is, though an app may give one to every card.` Of the model's 29 wrong presses 20 are this. Seven are of the step's fourth call (`click the 1st "OK" Button, then click it`), one each of findings 3 and 5.

My recommendation: go the other way. A test id names a component in the app's code, so every card, row and section made by it has the same one, as the step says of a dialog's id (`one name for many`). It would still find a thing (`IDENTITY_KEYS`), and say nothing of whether it is the same one once it is called something else. An `id` is one element's, and stays. Not tried.

### 9. Small points

- **One put-back that no guard notices:** a group's key by its heading less its count and badge (`t:#` in `groupKeyOf`). The one of a member's heading is noticed.
- **A guard that cannot say what is wrong:** with the line's words left out of `whoIs`, the test of `stoodas.test.ts` takes 5.6 GB and is killed, since `assert.deepEqual([told, …])` prints a node with its whole page. `told?.ref` would do.
- **A button is lost where another box says the line's words too, though its own box has an id:** `click the "OK" Button in the Card containing "New", then click it`, where a second New card comes beside it. `groupsBy` takes each box that says the words; one whose own `id` is there still should go first.

## What was run

### (1)

The seven guards on both trees. The put-backs of the line, 37 with their parts: 24 fail a unit file, 14 a browser file, two of them both.

### (2)

Each page is made at random: a section, a region, an article, a card with a heading and one without, a table's row, a row of `<div>`, a list item, a fieldset, a dialog; one to four of them; a state, a price, a name and a number in any order; with no key, an `id`, one made anew at each draw, a row key, a test id of its own and one they share; a count or a badge in the heading; in six layouts. The first press takes it away, puts another in its place, at the end or in front, changes all, changes its state, sorts, adds one, or changes nothing, at once or after 20 or 60 ms, one time in four with `Loading` between. The page notes which button of whom is pressed. 74 lines lost their thing: by the calls (a row's id made anew, the only one named by its place, a state that names it, a dialog's first words), by finding 6, or by the third small point. One line of the 1,320, on a session, lost its card with nothing to say why, and was right in eight runs more.

### (3)

Each shape was asked for `every Section`, by name and by what it contains, and led to in eight ways, on a page and on a session. The header, whose one thing is the menu, is that menu, as the step's fifth call has it.

### (4)

A click once and twice, a double and a right click, a tick by a click and by `set`, `enter`, `set`, `paste`, both kinds of drop-down, a date, a file, a drag, and `click it`; in a row and in a card, by a word and by a place; drawn anew at the click, as the button goes down and as it comes up, with `Loading` between for 0, 80 or 250 ms. The seven that fill something in ran 280 lines on three trees. Before the step 6 lines that were no drag waited out their time; none does now.

### (5)

Rows and list items, on the page, in a frame by its address and by its markup; three to seven changes; names alike in a third of the first 116 and in all of the last 80, keys in two fifths of the first. Each keeps one by its number, its name or its place, and asks four states both ways.

### The mends

Tried together on `27c8d382`: 1, 2, 3, 5 and 6; 7 alone, on `0d35f97d`. The type check passes, the unit files of the guards too, and on Chrome, each alone, `held`, `named`, `itidentity`, `ledplace`, `drawnanew`, `leadsto`, `members`, `every`, `keptinside`, `colonplace`, `past`, `pastanew`, `groups`, `ownlabel`, `profiletrust`, `screen`, `relations`, `twopages`, `bigpage`, `them` and `several`. They are not on main.
