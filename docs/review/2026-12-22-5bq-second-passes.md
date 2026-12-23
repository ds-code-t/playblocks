# Steps 5bc, 5bh, 5bo and 6a.6: the second passes

Chat `pass-5bq-1222`, 2026-12-22. This chat built none of what it checks. It proves the lines of steps 5bc (checks of the past), 5bh (whose what appears is), 5bo (the window an app's failure keeps) and 6a.6 (lines that pass and say what is not so) under "Second pass" in `docs/open-items.md`, by running the program as each line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `6ce0f0e4`, on Linux with the installed Chrome, Node 22.24, two cores. The main case of each finding was run again at `ef03cae6` (steps 5bi, 5bk, 5bl, 5bm, 6b-5 and 6c-2 in it) and stands; of finding 6 step 5bm has mended three cases of four. "New" means that the step brought it, "older" that the tree before the step does the same: the commit in front of each step was built beside it where that was in doubt. Each put-back and each mend was made alone in a scratch copy. The app is the recorded window `orders.uia.json`. Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| **5bc** (1) the guards and the thirteen put-backs | hold: each fails one |
| (2) lists made at random against a model | 60 histories, 1,301 questions: 5 wrong, all in one history (finding 4); 67 "cannot tell", all in lists with the state in front of the name, with two of one name, or with one text a row, as the calls have it. Beside the model: a row with a key of its own is taken for another's (finding 1) |
| (3) React, Vue, a table that reuses its rows, a frame of the page's own site | the first three hold: 49 histories, 1,176 questions, none wrong. In a frame no kept thing can be asked about (finding 3); with the mend, 22 histories in one, 480 questions, none wrong |
| (4) rules of real libraries, shown for half a second | hold: Emotion 11 and styled-components 6 with their rules written by script, Shoelace 2 (alert, menu, details, tooltip), and what never showed was not visible |
| (5) what it costs | holds: at rest 0.9 ms of the page's time a second (0.8 before); a rule written every 100 ms on 3,000 texts, 98 (86 before); a thousand components with sheets of their own, 7.5 (2.6 before). A check on 2,000 rows drawn ten times takes 2.3 to 5.5 s, with a key and without |
| **5bh** (1) the guards, ten times over, and the three put-backs | hold: ten of ten with nothing else running, each put-back fails one. With three other runs on the two cores, two of its tests run out of Playwright's 30 s now and then |
| (2) which press a message is of | holds: 156 tests, 1,625 rows, pictures and kept pages of 692 messages, none at a step that ended before its press began. The tree before the step gives 6 of 22 so in the plainest case |
| (3) a page that goes elsewhere, and the test's end | none at a wrong step. But beside a new address with no load nothing is told at all (finding 5) |
| **5bo** (1) the guard and the put-back | hold |
| (2) tests that fail in an app, with a page open and with none | 46 tests: one frame of the window for each phrase that failed in it. `glance --run` lists what stands in it, but for a `verify` that names the app at the end of its thing (finding 6) |
| **6a.6** (1) the guards and the sixteen put-backs | hold: each fails one |
| (2) every check and its opposite | holds: 7,149 pairs made of 65,160, and 73 of the guide's by hand, on a page and on a session: never both hold. The 690 of which the first line holds were read one by one: right, but for a ticked box (finding 7) and `before 40 dollars` (small points) |
| (3) two workers with masked values | holds: plain, in a map, in a list, two deep, among other words, `kept secret`: typed, compared, sent and logged by the other worker, and in a test that fails. In 159 files of the run none has one, and `store.json` alone while it runs |

5bh's line can be struck once 5 has a step, 5bo's once 6 has, 6a.6's once 7 has. 5bc's cannot yet: it waits on 1, 3 and 4.

To fix first: 1, a press in another order's row, with a mend that was tried (step 5bx has it); then 2, which sends whoever reads a failure to the proxy.

## Findings, most important first

### 1. A kept row that has gone is another row with the same first word, though its own key says no (older; in the past, new)

A row `Acme | Paid | #103` with `data-id="103"`. `save the Row containing "#103" as "order"`; then the page shows Acme's other order in its place, `Acme | Open | #101` with `data-id="101"`.

| Line | What it does |
| --- | --- |
| `click the "Delete" Button in {{order}}`, `in {{order}}, click the "Delete" Button` | **presses in #101, and passes** |
| `ensure {{order}} is visible` | **holds** |
| `ensure {{order}} contains "#103"` | holds, since it asks the text as it was kept |
| `in the last minute, ensure the "Open" Cell in {{order}} was visible`, with both orders listed one after the other | **holds**, of an order that never was open. Before step 5bc it did not |

On a page and on a session, and so with `data-row-key` (Ant Design's) as with `data-id` (Material UI's).

The cause: `sameOf` in `src/snapshot/same.ts` asks for the row's key first, and where no row has it goes on to its words. `Acme` is what the row is called, since no other row of the table says it, so the row that says it now is taken, and nobody asks whether that one has a key of its own that is another. The rule is there for the live element alone.

Tried: in `pointed`, a candidate counts only where not `want.key && c.key && c.key !== want.key`. Then the first three lines stop or fail (`{{order}} is found neither by its identity nor by its description`), the check of the past is right, and the 156 unit tests of `src/snapshot`, `stoodas.test.ts` and `past.test.ts` and `pastanew.e2e.ts` pass.

With no key the same lines press in #101 too, by step 5bg's call (a row is called by its first words). My recommendation for that: where the line that kept it named it by words of its own (`containing "#103"`), a row without them is another. Not tried.

### 2. A check that fails over a text with 407 in it is told as the proxy's fault (older)

The page says `Order 407`. `ensure the 1st Cell is "Order 408"` fails with

```
PbError: likely root cause (proxy): the proxy asked for a login; proxy used: system (…)
Possible cause: this may be a proxy problem (unreachable, or it asked for a login)
Cell #1 is "Order 407", not "Order 408"
```

`runs.summary` says `most frequent signal: proxy`, and the first sign of the test is the proxy. So for a price of $407, an order 14075, and one failed check of the past in a thousand, whose message has the time in it (`looked back to 06:04:07.407`), which is how it was found. A page that says `certificate has expired` is told as a certificate's fault the same way.

The cause: `ROOT_CAUSES` in `src/config/network.ts` looks for `407` anywhere in any error's message, and `flagNetworkCause` in `src/steps/run.ts` asks it of every failure. My recommendation: ask only what came from the network (a page that did not load, a service call), never a check, and `407` only as a status. Not tried.

### 3. In a frame of the page's own site, no kept thing can be asked about in the past (older)

`save the Row containing "Bob" as "bob"`, in a frame; Bob's state is Saving for a moment, then Idle.

| `in the last minute, …` | |
| --- | --- |
| `ensure the "Saving" Cell in {{bob}} was visible`, and `was not visible` | **both stop**: `cannot tell where Row "Bob Idle" stood`, which may be `because it is gone from the page, or stands in a frame of another site` |
| `ensure the 2nd Row is visible, then …, ensure it containing "Saving" was visible` | stops with the same |
| `in {{bob}}, …, ensure the "Saving" Cell was visible`, `the "Saving" Cell in the 2nd Row was visible` | right |

The frame has the page's own address, a `srcdoc` or an address of the same site; the row is there. The line of the step asks for such a frame.

Two causes, one behind the other. `nameOf` in `runTensedCheck` (`src/steps/run.ts`) takes only a ref like `n25`, and in any frame it is `f6n25`. Let through, the answer is wrong: `was not visible` holds, since `askElement` in `src/watch/world.ts` asks the top page's world first, and that answers for an element of a frame with the same origin, under the top page's name.

Tried: both mended, the second by asking the element's own document (`HOLDER` in `src/watch/feed.ts` answers only where `ownerDocument` is its own, and `askElement` goes on where it does not). Then every line of the table is right in the three kinds of frame, and the 480 questions of the model too. The first mend must still leave out a frame of another process, whose numbers are its own (`processOf` in `src/driver-browser/refs.ts` tells which); the trial did not.

### 4. An order that never was open is said to have been, where one of the same name went before it (new)

The rows of finding 1 with no key, drawn anew each time: `Acme, Open, #101`; then `Acme, Paid, #103` above it; then #103 alone.

`in the last minute, ensure the "Open" Cell in {{order}} was visible` holds, `was not visible` fails, and `the "#101" Cell in {{order}} was not visible` fails too: #103 is told to have been #101. Before the step both were right. Where the name is no secret (two orders of one customer, two people of one name) that is a wrong yes, not the "cannot tell" of the step's line. In the model: one history of the twelve in which names may be alike, 5 of its questions.

That the two are not one stands in the log itself, since for a moment both were listed. The past is asked of each moment straight from now (`on` in `src/steps/stoodas.ts`), so nobody looks at what stood between. My recommendation: go back moment by moment, so that #101 is another once it has stood beside #103; and where one goes as the other comes, and they share a name alone while two other texts differ, "cannot tell". Not tried.

### 5. After a new address with no load, nothing that appears is told (older)

A press goes to a new address by `history.pushState` or `replaceState`, as most apps of one page do, and a message shows with it, or 300 ms or a second later. The run has no row, no picture and no kept page of it: 0 of 48 messages, with either bell, here and in the tree before the step. With no new address, 8 of 8.

The cause: `heard` in `src/steps/bell.ts` forgets the page as it was known where the address is another, and with nothing to compare with nothing is new, until a step has looked at the page again. That is right for a page that has loaded. Here the document is the one it was, and so are its elements.

Tried: forget only after a load (`domcontentloaded`), and let `remember` take a frame of the address before. Then 48 of 48 are told, none at a step before its press. The unit tests were not run on it.

### 6. A `verify` that names the app at the end of its thing shows the page behind (older)

An app is open and a browser is in focus. `verify the "Name" Textbox in the "Orders" App is "Zed"` fails, and the run keeps the window. `glance --run` gives

```
page: Web, step 3 verify the "Name" Textbox in the "Orders" App is "Zed"
n2 textbox "Name" ="Bo"
n12 button "Elsewhere"
```

which is the page. With the app in front (`in the "Orders" App, verify …`), under a colon or after `switch to` it is the window. At `6ce0f0e4` a click, a check and `in the 2nd Row in the "Orders" App` do the same; step 5bm has those.

The cause: the frame `the page at soft failure` is of the test's page (`keepSoftCopy(ctx.ti, ctx.page)` in `src/steps/run.ts`) and does not say that the step was not on it, as the page of a hard failure does since step 5bm. Beside it, `tabOfPhrase` there says nothing for a phrase that names its app (`a.inApp ? undefined`), so the tools take whatever was kept last. Tried at `6ce0f0e4`: the app `findApp` gave is remembered for the phrase and told by `tabOfPhrase`. Then all four are right, the `verify` too. Step 5bz goes over the same hooks.

### 7. A ticked box is held to be nothing (older)

With `Terms` ticked, on a page and on a session:

| Line | |
| --- | --- |
| `ensure the "Terms" Checkbox is ""`, `is empty`, `is not {{yes}}` | **hold** |
| `ensure the "Terms" Checkbox is "true"`, `ensure {{yes}} is the "Terms" Checkbox` | **fail**: `Checkbox "Terms" is "", not "true"` |
| `ensure "Red, Blue" contains the "Terms" Checkbox`, and so of any text and any list | **holds** |
| `ensure the "Terms" Checkbox value is "true"`; `save the "Terms" Checkbox as "g", then ensure {{g}} is "true"` | hold |

The step's call says that a thing beside a value is what the thing holds. For a box, a radio button and an image nothing is, though the first two have a value, and an empty text is in every text. My recommendation: what a thing holds is its value where it has one that is no text (true and false), and a thing with no words at all (an image) is part of nothing, as an attribute that is not there is.

### 8. Small points

- **A message on a page that a press has loaded** is told once a step has looked at that page (8 of 8), and not before (0 of 8, 700 ms after the load); one that stands there at the first look never is, which is as the bell means it. A picture of a new page with a `status` or an `alert` in it would do.
- **`before` and `after` take an amount with its unit:** `ensure the 1st Cell is before 40 dollars` holds for a 5, where `before "$40" money`, `before {{price}}` and `before 40` are refused.
- **What is read off a thing in the app** (`enter the "Nope" Textbox value in the "Orders" App into …`), and a check of a kept thing of the app from the page (`ensure {{n}} is "Zed"`), fail with nothing of the app kept.
- **For step 5bn, beside its finding of a row named by its place:** `save the 1st Row as "bob"` of `Bob, Open`; then `Cid, Open` stands above `Bob, Paid`. `click {{bob}}` presses in Cid's row, with Bob's in sight. Its two words point to two rows, so none is taken by its identity, and `the 1st Row` is asked again.
- **`it` after a value, in the past:** `get {{bob}}, then in the last minute, ensure the "Saving" Cell in it was not visible` held whatever Bob said, new with step 5bc. Step 6b-5 has it: `"it" has nothing to refer to`. No guard asks it of the past.

## What was run

### Step 5bc

- (1) Put back alone: the thirteen of the line.
- (2) and (3) 131 histories of three to nine changes: tables and lists; drawn anew, written in place, moved by key; by React 19 and Vue 3.5 with a key and by index; four elements that show seven rows as they scroll; with `data-id` and without; the state in front of the name or behind it; two of one name; a row "Loading", an empty list, a page loaded again. The page writes down which element said what for whom. Each history keeps a row at some moment and asks some 24 questions of the past: a state by its words and by its place, one and none, `in {{row}}`, `it` and `them`, each both ways. Where the page used one element for two rows and gave no key, the answer may be the element's (57 were). First it is asked who the kept row is now, since that is what the past is asked of.
- (4) Each shown for 500 ms, and one text that a rule alone shows, written into Emotion's own sheet.
- (5) Chrome's own count of the page's thread for 8 s, after 3 s of rest, on this tree and the one before.

### Step 5bh

- (1) Put back alone: the three, against both files.
- (2) Six presses, each with a message that names it, at once, after 60 ms and after 500 ms, with each bell, twice: in lines of their own, in one line, in one place, gone after 400 ms, in two tabs, in two browsers, among checks, waits, an `if` and a colon, in a loop, beside a flow in the background in another browser, on a page that a press loads, with a new address, loaded again, and at the test's end. The page writes down when each press began and each message showed.
- (3) The same three, and 14 tests more of a new address, on this tree, the one before and the mend.

### Step 5bo

- 32 tests, 15 of them once with a page and once with none: a click, a check, a count, a colon, steps in steps, a loop, a flow, `verify` once and twice, one caught and one not, the test's own code, `fail the test`. Then 14 with the browser in focus. A failure of the test's own code, and `fail the test`, keep nothing of the window, as the call has it.

### Step 6a.6

- (1) Put back alone: the sixteen of the line.
- (2) 50 subjects and 15 with a how-many word, 14 comparisons with their opposites, 17 states and places, 69 things to hold against, 11 lists; a tenth of them, picked at random.
- (3) Every file the runs left was opened, packed ones too, and looked through for each secret. Pictures were not.
