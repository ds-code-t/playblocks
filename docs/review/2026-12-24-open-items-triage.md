# Open items, triaged: cornerstones first

Chat `triage-1224`, 2026-12-24. It sorts everything in `docs/open-items.md` as it stands on main at `798e0ee` (2,989 lines, 2,514 separate items under 225 group headings) so you can approve or reverse it in as few decisions as possible. Nothing is changed but this page. I read every line; I did not run the program, and where I say something looks closed, I read the code.

**How to use it.** Settle Category 0 first, in its order. Then take the chats A to O in any order: each stands by itself once Category 0 is settled. In each chat, clear the quick list in one sweep, then take the rest. The quick lists, and chats G, H, J, L and M whole, wait on nothing and can go before or beside Category 0. "Yes" to a batch approves every line in it; the lines under *Look at* are the ones a plain yes may not fit.

**How to read a reference.** `L1358` is line 1358 of `docs/open-items.md` at `798e0ee`. In a batch, `5bn 1358-1359` means those lines under the heading of step 5bn; the index at the end gives every heading in full. To see the lines themselves, whatever main holds by then:

```
git show 798e0ee:docs/open-items.md | sed -n '1358,1359p'
```

*Held call 49* is number 49 of your answers in `docs/review/2026-12-18-held-calls.md`. *Principle* names what a batch touches: `AG 22` is guiding principle 22 of `AGENTS.md`, `P Never guess` that section of `docs/principles.md`. "My lean" is mine alone, for you to push against.

## The whole of it on one page

| | Decide | Items | First, because |
| --- | --- | --- | --- |
| **0.1** | When a check cannot be sure: stop, say no, or let it hold | 12 | every check, wait and search rests on it |
| **0.2** | How many: `the`, `a`, a number, a plural, `every`, `any` | 14 | actions, loops and checks count by it |
| **0.3** | What a thing is called, what it says, and what it holds | 10 | finding, checking and saving all ask it |
| **0.4** | What `{{x}}` and `it` stand for: the thing, its value, or all that was saved | 15 | needs 0.2 (several under one name) |
| **0.5** | When the page redraws: is it still the same thing? | 11 | needs 0.4 (what a name holds) |
| **0.6** | What is shared, and how long it lives | 10 | changes a principle of yours; stands alone |
| **0.7** | How far hiding secrets goes | 13 | one policy for some 200 items; stands alone |
| **0.8** | What counts as proved: the second passes | 6 | last: 0.1 to 0.7 change what is worth proving |

| Chat | About | Quick | Depends or deeper | Waits on |
| --- | --- | --- | --- | --- |
| **A** What a check compares | checks, values, words of the language | 10 batches, 187 items | 2 batches, 28 items | 0.1, 0.2 |
| **B** Finding things | names, texts, places, rows, grids, frames | 5 batches, 70 items | 7 batches, 111 items | 0.1, 0.2, 0.3 |
| **C** What a person sees | colour, cover, scroll, states | 1 batch, 34 items | 2 batches, 31 items | 0.1, 0.3 |
| **D** Acting | press, type, choose, paste, dialogs, modes | 7 batches, 139 items | 1 batch, 10 items | 0.1 |
| **E** Saved names, flows and data | `{{x}}`, `it`, `given`, flows, the ledger | 3 batches, 45 items | 8 batches, 210 items | 0.1, 0.2, 0.4, 0.5, 0.6 |
| **F** Loops, waits and the past | several things, limits, waits, signals | 3 batches, 69 items | 2 batches, 65 items | 0.1, 0.2, 0.5 |
| **G** Definitions, profiles, settings | types, words, custom steps, selectors | 6 batches, 120 items | 4 batches, 105 items | nothing |
| **H** Where a line runs | browsers, tabs, apps, users, lines at once, the end of a test | 4 batches, 110 items | 2 batches, 25 items | nothing |
| **I** Secrets | what is hidden, where, at what price | none | 5 batches, 196 items | 0.7 |
| **J** What a run keeps | failures, pages, pictures, messages, the flip book | 6 batches, 155 items | 1 batch, 30 items | nothing |
| **K** What an agent gets | glance, sessions, long values, cost | 4 batches, 88 items | 1 batch, 16 items | 0.1 |
| **L** The Workbench | saving, menus, paused runs, looks | 4 batches, 114 items | none | nothing |
| **M** Under the hood | code structure, checks, how the chats work | 3 batches, 127 items | none | nothing |
| **N** Bugs and leftovers | known faults, stale lines | 4 batches, 138 items | 2 batches, 40 items | 0.1, 0.2, 0.3, 0.4, 0.5, 0.7 |
| **O** Proof, machines, later | second passes, Windows runs, tech debt | 3 batches, 40 items | 1 batch, 120 items | 0.8 |

Together: 8 cornerstones (91 items), 63 quick batches (1436 items) and 38 that depend on a cornerstone or need a closer look (987 items).

## Category 0: the cornerstones

### 0.1 When a check cannot be sure: stop, say no, or let it hold

- **Built:** Four answers are built, and which one you get depends on what is missing.
  - The thing asked about is not there: the check fails, and `is hidden`, `does not exist` and `no …` hold.
  - Nobody can tell what is meant (a name nothing ever saved, one of two alike kept things): the line stops.
  - The place or the description is what finds nothing: the check **holds**. `ensure no email in the "Contcat" Section` warns in the log; `ensure no Button in the "Contcat" Section` says nothing at all (L706).
  - Whether a person can see it cannot be told (words on a photo, a gradient, another site's frame): it counts as seen.
- **Other ways:** (b) A check that something is absent stops when its place, its description or the thing it is compared with finds nothing. (c) Doubt about sight stops too, instead of counting as seen.
- **Principle:** `docs/principles.md`, "Never guess" ("An empty set is a value (false), never an error by itself") and "What a person sees". The rule that doubtful sight counts as seen is an exception to "Never guess" that no principle states.
- **What each choice settles:**
  - **Keep:** confirms A1, B5, C1, D6, E6, F4 and K4 as built.
  - **(b):** rewrites L547, the three exceptions in L557, and L706; reshapes A1, E6 (L626-L627) and F3 (L777, a wait for a misspelt Loading mark that ends at once); closes bugs L2643, L2720 and L2766.
  - **(c):** rewrites C1 (L537, L1137, L2330) and part of F4; more ordinary pages would stop a step.
- **My lean:** (b), with a setting to loosen it. A misspelt place makes a check that can never fail, which is the very reason a misspelt saved name already stops (L1358).
- **Where it stands:**
  - Decided by the lead on Dan's go, for review
    - L23: `hidden` and `invisible` hold when nothing is found
  - Judgment calls in step 5dj (what words stand on, and an answer made ready for a Dialog)
    - L538: Words are seen where what they stand on cannot be told
  - Judgment calls in step 5bv (checks and gestures that passed wrongly)
    - L546: One of a list that is not there decides where the others leave it open
    - L547: A check that nothing is as described still holds where the description is held against what is not …
  - Judgment calls in step 5az (what a comparison is)
    - L557: A comparison with a value of a thing that is not there does not hold, with `not` or without
  - Judgment calls in step 6a.6 (lines that pass and say what is not so)
    - L706: `no email in the "Contcat" Section` holds, and the log warns that nothing was there to look in.
  - Judgment calls in step 3t-3 (what the passes of steps 3e, 3j, 3l, 4c and 5a found)
    - L871: Where two fit, a check looks again until its time is up, then stops and says how many fit
  - Judgment calls in step 5dv (a kept thing, and `it`, is itself or nothing)
    - L1305: Where nobody can tell whether a kept thing is there, a line that asks stops.
  - Judgment calls in step 5bn (names nothing was saved as, loops over a saved name, a thing named by its place, …
    - L1358: A check of a name nothing was ever saved as stops, whatever it asks
  - Judgment calls in step 3g (what the evaluator reads: references, truth, a field's error)
    - L1585: A comparing word held against a reference that finds nothing is refused, naming it
  - Judgment calls in step 5ag (a check of the past is asked of the page as it stood)
    - L2243: It says "cannot tell" where it cannot, and an `if` stops there
  - Judgment calls in step 5ah (what an element's own style draws)
    - L2329: Words on a picture or a gradient are taken as seen

### 0.2 How many: `the`, `a`, a number, a plural, `every`, `any`

- **Built:** `the` is exactly one, and two that fit stop the step. `a` is the first that fits. A number always means that many: `click the first 2 Rows` with one Row waits, then fails. `every` needs one, a plural two, `any` may be none. In a run over several, one that is gone at its turn is skipped, one that is hidden stops the line. `the 1st Checkbox in every Row` is one for each Row.
  **Open gaps:** `a` in a check has two answers today (L873: any Row that fits, or only the first one); a plural alone means every one in a check, a save and a loop but is refused in a click (L1929); two rows that fit are both used in a table and refused in a page of plain boxes (L1345, "yours to say"); `any … does not` means another thing in the past than now (L2764).
- **Other ways:** (b) Your own held calls 49 and 50 of 2026-12-18: `the` takes the first that fits, `the only` is exact, and `a` goes altogether. The lead set them aside on 2026-12-21 (L22, L2522). (c) A number takes as many as there are. For the gaps: `a` in a check holds when any one does; a plural alone is every one, everywhere; one rule for rows, marked or not.
- **Principle:** "Never guess"; "The grammar" ("There is one way to write each thing"); `AGENTS.md` 22.
- **What each choice settles:**
  - **Keep:** confirms A6, B3 and E4, and the counting half of B5 and F1.
  - **(b):** undoes L22 and every "2 elements match" stop (B5, B7, F1, L1306); with the word `a` gone, the gap of L873 goes too.
  - **(c):** rewrites L42, L284, L376, L1366 and L1930.
  - **The gaps:** the first settles L873 and L1041; the second L1929, L1923 and L1488; the third B5; the fourth the bug L2764 and L50.
- **My lean:** keep `the` as exactly one, against your held call: a line that quietly takes the first of two can press the wrong one and pass. Close the gaps with "`a` in a check holds when any one does", "a plural alone is every one, everywhere", and one rule for rows: stop and ask.
- **Where it stands:**
  - Decided by the lead on Dan's go, for review
    - L22: `the` takes exactly one
    - L42: `the first 2 …` wants two, as `2 …` does
  - What a style draws beside a thing's words is heard wherever a line asks what it says (the lead's call, …
    - L50: Of several, `did not` and `was not` mean that none of them did, at any moment
  - Judgment calls in step 5fw (a loop over `them`, and so many of a set)
    - L284: A line that says how many stops where fewer were done
  - Judgment calls in steps 5em and 5ft (each of several at its turn: a loop, `every`, `them`, a repeat group)
    - L291: Where all of them are gone before each had its turn, the line fails
  - Judgment calls in step 6b-12 (a type's own way a state shows, `the first 2`, a kept thing among others, what …
    - L376: `the first 2 …` wants two wherever it stands
  - Judgment calls in step 5cp (`them` and `it` over several things)
    - L503: One of `them` that is on the page but out of sight stops a phrase that acts
  - Judgment calls in step 3t-3 (what the passes of steps 3e, 3j, 3l, 4c and 5a found)
    - L872: `the` counts wherever a step or a check says it
    - L873: Open: `a` in a check.
  - Judgment calls in step 5go (one in every one of several, things with no box of their own, the field of a …
    - L1126: What is said of one at a place in every one of several is said of each, and one that has none there …
  - Judgment calls in step 5cz (a row with no markup, questions about a name, cut names, what `check` knows of …
    - L1345: Where two lines of a page say a row's words and both hold what is asked for, the step stops and …
  - Judgment calls in step 5ec (a number in a context, and grids the rules do not know)
    - L1918: A count in front of a line says how many places there are, and is held to
  - Judgment calls in step 5ch (a head that holds more than its titles, a number of things not there yet, a …
    - L1929: An action takes no plural alone, whatever stands beside it
  - Found by step 5bk
    - L2764: A denied claim after a how-many word means one thing now and another in the past …

### 0.3 What a thing is called, what it says, and what it holds

- **Built:** Three questions, three answers. **Called** (to find it): the label or words a person reads. **Says** (`contains`): its words, with what a style draws beside them. **Holds** (`is`, a save): its own text, a field's typed text, `"true"` for a ticked box. So a cell `42` with a drawn `kg` holds 42, says `42 kg`, and both `is "42"` and `is "42 kg"` pass. A filter asks what a thing is called *and* says; a check asks only what it says, except that a box with no words of its own also says its label.
- **Other ways:** (b) A filter and a check ask exactly the same. (c) What a style draws is part of the value, so only `is "42 kg"` holds. (d) A box never says its label.
- **Principle:** `docs/principles.md`: "A thing's value is what stands in it or on it, never its label or its name", and "Checks and filters go through one predicate, so they never drift apart". So does held call 11, which you locked: one predicate, used as a filter and as a check. L154 goes against both as built.
- **What each choice settles:**
  - **Keep:** confirms B1, B2, B9, B10, C3, and the password-box calls in I1.
  - **(b):** rewrites L154, L155, L159 and L373 (so all of B9); closes bug L2660.
  - **(c):** rewrites L46, L49, L51, L2340 and most of B10.
  - **(d):** rewrites L373 and L218, and C3.
- **My lean:** keep the three questions, and take (b): one rule for filter and check, as your principle says.
- **Where it stands:**
  - Decided by the lead on Dan's go, for review
    - L41: With nothing said of the words, each element with words right in it is a Text
    - L45: What a style draws beside a thing's words is heard wherever a line asks what it says
  - What a style draws beside a thing's words is heard wherever a line asks what it says (the lead's call, …
    - L46: Such a thing is "42" and is "42 kg"
  - Judgment calls in step 6d-8 (what a filter reads of a thing, a project's files in a tool, a reference in a …
    - L154: A filter looks through all that a thing is called and says, a check of the thing through what it …
  - Judgment calls in step 5ca (the rest of what pass 5bq found)
    - L218: Beside a value, a Checkbox, a Radio, a Switch and a Toggle are whether they are ticked
  - Judgment calls in step 6b-12 (a type's own way a state shows, `the first 2`, a kept thing among others, what …
    - L373: A box, a radio button or a switch with no words of its own says what its label says, in a check as …
  - Judgment calls in step 6a.7 (the rest of what the 6a passes found)
    - L642: A label is what a person sees of it
  - Judgment calls in step 3x (the rest of what pass 3s found)
    - L861: A page's words are the letters a person reads, everywhere
  - Judgment calls in step 5gb (a secret in parts, a password box's words, words on a sheet of their colour, …
    - L1134: A password box holds what is typed in it and shows dots, so it is a Text with no words
  - Judgment calls in step 5au (a control under its drawing, words a style draws, a time after a value)
    - L2340: A thing's value stays its own words

### 0.4 What `{{x}}` and `it` stand for: the thing, its value, or all that was saved

- **Built:** A kept thing is itself where a line needs a thing (`click {{row}}`, `is visible`, `contains {{k}}`) and its value **as it was kept** where a line compares (`{{k}} is "Open"` still holds after it closed). `{{row}}'s label` reads now, `{{row.label}}` is as kept. Asked of the past, the same comparison looks at the live thing instead (`{{total}} was greater than 40`, L541). A name saved many times is the last one alone, and all of them after `any of`, `all of` or in a loop. `it` works the same way.
  **Open:** a kept box that is not ticked is "not empty" though the box itself is empty (L2599); a kept set handed to a flow by its name alone passes only the last one, with nothing said (L2639, point 7 of the pass of 5cg, whose advice is to hand on the whole set).
- **Other ways:** (b) `{{x}}` is always the live thing, and a kept value is written another way. (c) A name that holds several always means all of them, or always the last.
- **Principle:** `docs/principles.md`, "The grammar": "What is kept says which moment it is of" and "A kept value means the same in every worker and locale", two lines that step 6a.3 added. Held calls 31 and 42, never locked, lie behind them.
- **What each choice settles:**
  - **Keep:** confirms E1, E3, E4 and E6.
  - **(b):** rewrites L38, L541, L703, L816 and L818, all of E1, and answers L2599; a comparison then gives another answer in another worker.
  - **(c):** rewrites L298, L308, L622, L700, L1360 and E4; the pass's advice alone changes only L308, L312 and L2639.
- **My lean:** keep, but make the past and the present read alike (L541), and hand on a set whole.
- **Where it stands:**
  - Decided by the lead on Dan's go, for review
    - L38: A kept element in a comparison is its value as it was kept
    - L39: A kept thing that a thing on the page contains is the thing itself
  - Judgment calls in step 5en (names that keep several, stored data, places in stacks)
    - L298: After a word that says how many, a name is all that was saved under it, by many saves too
  - Judgment calls in step 5cg (several things kept together under one name)
    - L308: To look in a name that one save gave several things is to look in any of them
  - Judgment calls in step 5bv (checks and gestures that passed wrongly)
    - L541: A check of the past about a kept thing asks how the thing stood
  - Judgment calls in step 6a.8 (what a given line reaches, names of several things, what is not there, numbers …
    - L622: A step on a given name of several things is on each of them, whatever word named them
  - Judgment calls in step 6b-3a (`get`, and `it` as a value)
    - L683: `it` as a value is what the phrase just before gave
  - Judgment calls in step 6a.6 (lines that pass and say what is not so)
    - L698: A bare reference in `set` is the thing it holds, where it holds one, else what is kept under its …
    - L703: A value is a thing where it is what the thing holds
  - Judgment calls in step 6a.3 (values kept)
    - L816: A saved thing's parts are what they were when it was saved
    - L818: `save {{t}} as "u"` saves the value, not the thing
  - Judgment calls in steps 5g and 5n (lines that found, named or acted wrongly)
    - L838: `{{r}}` is the element itself wherever a line asks for a thing
  - Judgment calls in step 6c's design (`docs/review/2026-12-21-6c-design.md`, section 9)
    - L1597: A bare reference that holds an element is that element when a check asks something of it.
  - Left by step 6b-12, each older than it, small leftovers for Dan's later review
    - L2599: A kept box that is not ticked is not empty, and one asked by its words is …
  - Bugs
    - L2639: Found by the pass of 5cg (`docs/review/2026-12-23-5cg-second-pass.md`): 7 and 10, calls for Dan; …

### 0.5 When the page redraws: is it still the same thing?

- **Built:** "Itself or nothing." A row is told by its key, else by the first words that set it apart; a dialog by its heading, never its id; a button by its words and the row it is in. When the next order is written into the same box, the old name is lost and the line stops. When something cannot be found again for sure, the setting `namedFallback` (default `warn`) looks for it by its description and logs a warning (L39; the pass of 5bt advised `error`).
- **Other ways:** (b) `namedFallback: error` by default: never a look-alike. (c) Looser: whatever now fits the words is meant, as in plain Playwright.
- **Principle:** "Never guess" ("Finding an element again scores every candidate and never takes the first fit", "a fallback is logged"); `AGENTS.md` 22 for the setting.
- **What each choice settles:**
  - **Keep:** confirms E11 and F1, and the redraw half of E1 and F4.
  - **(b):** rewrites L39, L938 and L1297; a test whose page swaps a button for a similar one fails.
  - **(c):** rewrites all of E11, L292 in F1, L1305, and brings back the wrong presses that steps 5bx, 5eg and 5gx closed.
- **My lean:** keep the strict rules, and take (b): a warning in a passing test is seldom read.
- **Where it stands:**
  - Judgment calls in step 5eg (the next one written into the same element, and what is drawn away while it is …
    - L745: A box that is still there is another once its heading and one more of its texts say something else
    - L749: A row that says what the one beside it said is that one
  - Judgment calls in step 5bx (a kept thing taken for another)
    - L758: The only one of its kind, named by its place alone, is lost once any of its words is another
    - L759: Where a line names a row by words that tell every row apart, as its first words do, both have to be …
  - Judgment calls in step 5bg (a place that has gone, and a wait for several)
    - L770: What a thing shares with the next of its kind says which it is only while it is still called what …
  - Judgment calls in step 5aq (a place in front of a line, and what a press was on)
    - L827: A place called by its plain name, or by its type alone, is found again by that
    - L828: A place told by its order, by a state or by what it holds is never found again by those words
  - Judgment calls in steps 5g and 5n (lines that found, named or acted wrongly)
    - L837: An element a line has found stays that element
  - Judgment calls in step 5gx (a kept thing in a list drawn anew, or drawn with no keys)
    - L1286: A check that a kept thing is gone stops where its row still says its name, though its state is …
    - L1294: A new name in the place of one that went is the same button with a new name
  - Judgment calls in the last part of step 5dv (the past of what is gone, what the project's code gives, walk …
    - L1298: A button that the page moves into a row with another key is another

### 0.6 What is shared, and how long it lives

- **Built:** **The ledger outlives a run** and is read only where a test names it (L19). **A flow is open:** it reads what the test saved and saves into the test, unless its caller gives a key or isolates it (L954, L972). Both are what you said on 2026-12-18 (held calls 75, and 15, 17 and 84), but those calls were never locked, and two principles that said otherwise were reworded to fit. Around them: a run inside a run shares nothing, a step kept for the run (`reuse: 'run'`) leaves its names in every test, a live session keeps its own run store.
- **Other ways:** (b) The ledger is cleared at the end of each run. (c) A flow is sealed again and gets only what it is handed; `isolated: true` on the root profile already does this for one project.
- **Principle:** `AGENTS.md` 15 ("it lasts one run at most" now has "but for the ledger", by the lead) and 16; `docs/principles.md`, "Values, data and services" ("a flow is sealed" is gone, by step 6b-2).
- **What each choice settles:**
  - **Keep:** confirms E8, E9, E10 and L2.
  - **(b):** restores principle 15 as you wrote it, leaves E10 little to do, and closes L2674, L2675 and L2697.
  - **(c):** rewrites L972, L974, L981, L983 and L984, most of E8 and E9, and what a paused run shows (L2).
- **My lean:** lock the four held calls; the new wording of both principles then only follows them.
- **Where it stands:**
  - Decided by the lead on Dan's go, for review
    - L19: The ledger outlives a run, and is read only where a test names it
  - Judgment calls in step 5hi (the ledger, and what a run's tests share, across runs and machines)
    - L70: A run inside another has a run's map of its own
  - Judgment calls in step 6b-6 (what a flow is handed, a run left for the end, waits)
    - L587: What is left for the test's end reads and saves where it was left
    - L588: The current context is passed as it stands
  - The logic and the grammar engine
    - L954: Judgment calls in step 6b's design (`docs/review/2026-12-21-6b-design.md`, section 11, 23 calls), …
  - Judgment calls in step 6b-1 (one kind of map, one look-up, and where a save goes)
    - L956: A line with a name saves where any line does
    - L968: A step kept for the run (`reuse: 'run'`) leaves the same names in each test
  - Judgment calls in step 6b-2 (a flow's key, isolation and declared inputs)
    - L972: A flow reads what the test saved, and saves into the test
  - Judgment calls in step 5l (secrets left in the files)
    - L1414: What a live session saves to the run, or tracks, is kept in a folder of its own
  - Judgment calls in step 1b (flows, the demo and the Workbench)
    - L1679: A save to the test inside a flow

### 0.7 How far hiding secrets goes

- **Built:** Far. What is typed into or read from a password, card or code field is a secret even if nobody marks it. A secret of eight letters or more with a digit is known in any grouping, in capitals, cut into pieces. Once a page spells one out letter by letter, its first three letters are starred everywhere in that test. When a picture cannot say where a secret stood, the whole picture is grey. The price: with `Welcome1` typed on such a page, `Welcome back` is starred too, `Summer2026` stars `Summer 2026`, and tests with secrets lose pictures.
- **Other ways:** (b) Whole values and their groupings only: no beginnings, no guesses. (c) Only what a line or a profile marks as secret.
- **Principle:** `AGENTS.md`, "Run records and dashboard" ("Secrets are never stored in clear text"); `docs/principles.md` ("Masking works by value, not by where it was typed").
- **What each choice settles:**
  - **Keep:** confirms I1 to I5 in one go, but for the lines named there.
  - **(b):** removes most of I2 and the whole-picture rules in I3 (L1374, L1378, L1387, L1389 to L1392); N3 becomes accepted.
  - **(c):** rewrites I1 (L1396, L1397, L1408, L1418) and lets a typed `hunter2` into the record.
- **My lean:** keep what counts as a secret and the groupings; drop the three-letter beginnings unless a real page needs them. They cost the most and hide ordinary words.
- **Where it stands:**
  - Decided by the lead on Dan's go, for review
    - L36: A secret the page writes another way is still the secret
  - Judgment calls in step 5dm (secrets in Playwright's own trace)
    - L123: A picture in a trace is one grey dot while the page shows a secret
  - Judgment calls in step 3y (a secret read as another kind of value)
    - L901: The keys of a masked reply, and true, false and null in it, stay
    - L903: What an expression makes of a secret beyond reading it is not known as one
  - Judgment calls in step 5fm (what was left of secrets in Playwright's trace, and in the record beside it)
    - L1148: A long secret is known by its letters and digits in every text the reporter masks
  - Judgment calls in step 5eh (secrets in attached files, as numbers, over a socket, said in groups, cut in …
    - L1185: A secret of eight letters and digits or more, one of them a digit, is that secret in any text of …
  - Judgment calls in step 5et (what a run keeps of a secret in part, and what an earlier try kept of one)
    - L1240: How a secret begins, where a page repeats it, is masked in that page's own test alone
  - Judgment calls in step 5ar (a secret said another way)
    - L1369: A secret of eight letters and digits or more, one of them a digit, is that secret in any text of …
  - Judgment calls in step 5gd (a key that a page writes in parts, and closed shadow roots)
    - L1378: In a picture, a text that ends with three letters or more of how a secret begins is covered with …
  - Judgment calls in step 5de (a secret in the picture of a page that moves, all that was left)
    - L1387: Once a page has written a known secret letter by letter, three letters of how it begins are masked …
  - Judgment calls in step 5l (secrets left in the files)
    - L1408: What a password, card or one-time-code field holds, filled by the page or by plain code, is a …
  - Judgment calls in step 5s (secrets typed plain, in pictures, and in an app's window)
    - L1418: What goes into a password, card or one-time-code field is a secret of the test from before its …
  - Judgment calls in step 2f (wrapped links, and a secret as it is typed)
    - L1654: Not covered

### 0.8 What counts as proved: the second passes

- **Built:** Two rules are both written down. Held call 57, locked by you: every removal is proved by a chat that did not make it (L2944). Your rule of 2026-12-24, as the lead reads it: a fix that came out of an earlier fix has no second pass, urgent ones too (L20, L52, L2779). By the second, 55 of the 120 lines under "Second pass" have no pass report in Git; 35 of those are marked urgent, most of them checks that passed wrongly or secrets left readable.
- **Other ways:** (b) Give a pass back to the urgent ones only. (c) Go back to call 57 for all of them.
- **Principle:** `docs/plan.md`, "What a finding becomes"; held call 57. One of the two has to be reworded.
- **What each choice settles:**
  - **Keep:** strikes all of O1, and L2944 goes.
  - **(b):** O1 becomes the list marked **urgent** in chat O.
  - **(c):** O1 becomes every line in the "no pass" column.
  - Either way the four review pages of 2026-12-21 (L2756) stay a reading list for chats A, D, G, J and M.
- **My lean:** (b). Decide it last: the first seven answers change some of the code these passes would prove.
- **Where it stands:**
  - Decided by the lead on Dan's go, for review
    - L20: A second pass is for a new feature or an urgent fix; a small fix of an earlier fix has none
    - L52: Every fix that came out of an earlier fix or its pass goes without a second pass, urgent ones too
  - Held by Dan, 2026-12-18
    - L2522: `docs/review/2026-12-18-held-calls.md` holds 90 calls from the 2026-12-18 talk, with what to check …
  - Bugs
    - L2756: Questionable judgment calls, for Dan's review: the four review pages list them, most doubtful …
  - Second pass (a chat that did not build it)
    - L2779: A fix that came out of an earlier fix or its pass has no pass step (Dan, 2026-12-24); its line …
    - L2944: Held call 57: every removal is proved by a chat that did not make it, by running the program and …

## Principles reworded while the chats were building

Each is on main now. A yes to the cornerstone or batch beside it approves the wording too; the rest want a yes of their own.

| Principle | What changed | By | Decide in |
| --- | --- | --- | --- |
| `AGENTS.md` 15 | Sharing lasts one run at most, **but for the ledger** | the lead, 12-24 (L19), after held call 75 | 0.6 |
| `AGENTS.md` 19 | "Tier" became "level"; human and full mode became an axis of their own | step 2d (L30) | D7 |
| Values, data and services | "A flow is sealed" became "a flow reads what it is passed and what the test saved" | step 6b-2 (L972), after held calls 15, 17, 84 | 0.6 |
| Values, data and services | A text is masked while whole and cut after | step 5bf (L1279) | 0.7 |
| Records and publishing | The ledger is "always named, in the save and in the reference" | step 6b-3b (L598) | 0.6 |
| The grammar | A value is text until something says what it is, with one exception for order words | step 6a.1 (L1060) | A4 |
| The grammar | A thing's value is never its label or its name; a part takes a possessive | step 6a.2 (L790) | 0.3, A9 |
| The grammar | What is kept says which moment it is of | step 6a.3 (L816) | 0.4 |
| Never guess | "No" is an answer where nothing is in doubt; a comparison stops only where no answer would be true | steps 3z and 5x (L1539, L1566) | 0.1 |
| The composite and capture | Default capture "as rich as a time budget allows" became "a plain run keeps little" | the lead, 12-21 (L21) | J1 |
| The composite and capture | Live pages: elements are found by PlayBlocks' own finder, and Playwright's locators only give the input | phase 6b (L1693, "for Dan to read") | D7 |

## One sweep over everything

**(a) Quick and independent.** Yes or no, nothing else to settle first:

- **A** A2 Numbers, money, sizes (19); A3 Dates and lengths of time (15); A4 Text or typed value (42); A5 Adverbs, patterns and the `comparison` setting (14); A7 Kinds in slots (`'Button/Link: {{x}}'`) (25); A8 Finding values inside text (13); A9 Parts of a thing (`whose`, `'s`) (13); A10 Which words fit which things (12); A11 Forms that are refused (15); A12 Hints, advice and the writer (19)
- **B** B4 Places: near, above, in, after (17); B6 Grids and column titles (27); B7 Frames and the Page (7); B11 Letters, spaces and lines as shown (13); B12 What Pick and the recorder write (6)
- **C** C2 Covered, dimmed, scrolled away, turned (34)
- **D** D1 Where a press lands (18); D2 Typing into fields, masks and dates (32); D3 Drop-downs (27); D4 Paste (11); D5 Dialogs (24); D7 Intrusiveness levels (15); D8 Verbs and keys (12)
- **E** E2 A name can't stand in for words of the line (4); E5 Saving, changing, forgetting (12); E7 Templates and worked-out values (29)
- **F** F2 Loop and time limits (11); F3 What a wait waits for (37); F5 Signals and what "appeared" (21)
- **G** G3 Your own element types (15); G5 Words, meanings and code (38); G6 Custom steps (17); G7 Editing, copying, switching off (20); G8 Selectors and web components (21); G10 The design of definitions (9)
- **H** H2 A place leads the line, then the test is back (43); H4 Who acts (16); H5 Desktop apps (18); H6 The end of a test, and the background (33)
- **J** J2 The page and picture of a failure (41); J3 How pages and pictures are stored (43); J4 Who caused a request or a message (11); J5 Error messages (29); J6 Flip book, entities, dashboard (23); J7 Files a run writes and reads (8)
- **K** K1 The outline and the glance (34); K2 Agent operations and the guide (8); K3 A live session against a test (8); K5 What PlayBlocks costs (38)
- **L** L1 What Save writes, undo (31); L2 Flows and paused runs (22); L3 Menus, keys, canvas, editors (43); L4 Look and layout (18)
- **M** M1 Engine and code structure (79); M2 Checks, tests and house rules (35); M3 How the chats work (13)
- **N** N2 Stops, waits or answers unclearly (113); N4 Lines that look closed on main (12); N6 Small points kept on review pages (4); N5 Tests that fail now and then, missing guards (9)
- **O** O2 Windows runs, attended (21); O3 Tech debt (10); O4 Locked by you, still to build (9)

**(b) Later.** In the order the cornerstones free them:

- After **0.1**: A1 A thing or name in the check is missing (13); C1 Words, colours and grounds that hardly show (20); D6 Human, fallback and full mode (10); K4 Long values (16)
- After **0.1 to 0.5 for the rule each breaks**: N1 A line passes or acts wrongly (29)
- After **0.1, 0.2**: B5 Rows on pages with no table markup (8)
- After **0.1, 0.5**: F4 Checks of the past (35)
- After **0.2**: A6 Lists and how-many words in checks (15); B3 Counts in actions, contexts and loops (12)
- After **0.2, 0.5**: F1 Each of several at its turn (30)
- After **0.3**: B1 Which words name a control (41); B2 What counts as a Text (15); B9 Filters (`containing …`) (5); B10 A thing's value against its words (21); C3 Ticked, empty, disabled (11)
- After **0.4**: E1 Kept things in every slot (37); E3 `it` and `them` (40)
- After **0.4, 0.1**: E6 `given` lines (17)
- After **0.4, 0.2**: E4 Names that hold several (21)
- After **0.5**: E11 Is it still the same thing? (37)
- After **0.6**: E8 What a flow is handed (21); E9 Where a save goes, keys and isolation (25); E10 The ledger as a map (12)
- After **0.7**: I1 What counts as a secret (35); I2 Parts, groups and rare spellings (43); I3 Pictures (34); I4 Playwright's trace, attached files (31); I5 Names, reports, history and live sessions (53); N3 Secrets left in clear, each rare (11)
- After **0.8**: O1 Second passes (120)
- After **G1**: G2 Refused, or only asked about (30)
- After **H1**: H3 Where the test is after lines side by side (14)
- **Waits on nothing, but needs a closer look**: B8 Built-in profiles and the Main Area (9); G1 What stops when something in the project is wrong (10); G4 Profiles in force (23); G9 Settings (42); H1 Lines at once share one mouse (11); J1 What a plain run keeps (30)

## The downstream chats

### A. What a check compares

**(a) Quick**

- **A2 Numbers, money, sizes** (19). A number needs the whole text; `1,234` with no locale is refused (two readings) unless both readings give the same answer; money takes the locale's first currency; a KB is 1000 bytes; `about` allows 5%.
  - *Other way:* guess the common reading; read `1,234` as 1234 with no locale; KB as 1024.
  - *Principle:* P Never guess; P The grammar ("Every comparison word follows one rule"); AG 22
  - *Look at:* L1842 the `about` margins and L1823 the no-locale rules are the two lines with real numbers in them; L1575 `is 1.5` must be written `"1.5" number`.
  - *Lines:* 6a.8 629-630 · 6a.7 644-646 · 5gb 1140 · 5x 1541-1542, 1544 · 6a.1 1547, 1549 · 3z 1569, 1572-1575, 1579 · 12-18 1823 · 12-16 1842
- **A3 Dates and lengths of time** (15). A time with no unit is refused, `month` and `year` are calendar time only, a sum keeps the offset and time it was written with, `before`/`after` are for dates and never amounts, `between` takes both ends.
  - *Other way:* bare numbers as milliseconds; `between` leaves its ends out.
  - *Principle:* P The grammar; P Never guess
  - *Lines:* 5ca 224 · 6a.8 635-636 · 6a.7 647 · 3y 905 · 6a design 1061 · 5x 1543 · 6a.1 1556, 1558-1560 · 3z 1576-1578, 1580
- **A4 Text or typed value** (42). Text is text until something says its type, so `"02134" is "2134"` fails; an order word between two texts takes the one type both are wholly written as; a typed value prints as it came in; what is read off a thing is a value on either side.
  - *Other way:* type a text by its looks; always ask for the type by name.
  - *Principle:* P The grammar ("A value is text until something says what it is"), whose one exception is L1060
  - *Look at:* L1060 the one exception goes against held call 33 ("no matching by shape"); L1063 yes/no and on/off read as true/false; L1550 `address` is a stricter kind of `loose-address`.
  - *Lines:* 5az 558-559 · 6a.6 702, 704, 710 · 6a.3 808-813, 815 · 6a.4 1045-1048 · 6a design 1057, 1060, 1063, 1066 · 3h 1502 · 5x 1539-1540 · 6a.1 1548, 1550-1555, 1557, 1561-1563 · 3z 1565-1568, 1570-1571, 1581 · 3g 1588
- **A5 Adverbs, patterns and the `comparison` setting** (14). The setting changes how a check compares, never what may be written; an adverb says how two values compare and is refused with `is a …`; a pattern stays a pattern, flags and all.
  - *Other way:* the setting also reaches names in front of a type.
  - *Principle:* AG 22; P The grammar
  - *Look at:* L2555 needs your word: `literally` fills templates although its explanation says it does not, so it repeats `precisely`; fix it or drop it.
  - *Lines:* 6d-9 173 · 6d-6 178-182 · 5az 560 · 6a.6 709 · 6d-3 1092-1094 · ph.6a.2 1704 · 12-17 1832 · bug 2555
- **A7 Kinds in slots (`'Button/Link: {{x}}'`)** (25). A slot takes only its kinds; of two related types the narrower wins, two others that both fit stop the step, and so does an empty slot.
  - *Other way:* take the first kind that fits.
  - *Principle:* P Never guess; AG 24
  - *Look at:* L585 a text is never read as the name of a thing.
  - *Lines:* 6b-13 386-391 · 6b-6 585 · 6a.6 711 · 6a.5 713-728 · 6a design 1065
- **A8 Finding values inside text** (13). The kind says what is looked for (`the first number in …`); a pattern with one group gives that group; nothing is added to plain text; `replace` changes the value, never the page.
  - *Other way:* a pattern gives the whole match; `replace` saves by itself.
  - *Principle:* P The grammar
  - *Lines:* 6a.4 1037-1044, 1051-1053 · 6a design 1064 · 3l 1526
- **A9 Parts of a thing (`whose`, `'s`)** (13). A part takes a possessive, a conversion takes none; a missing part reads as nothing: `exists` tells it, a save stops.
  - *Other way:* also allow `the label of the Textbox`.
  - *Principle:* P The grammar ("A part of a thing or a value takes a possessive")
  - *Lines:* 6a.2 790-796, 802-804 · 6a design 1058 · 3g 1589 · 5m 2027
- **A10 Which words fit which things** (12). A word that needs a tag the type lacks is refused when read (`dismiss` a Textbox), and the tag tables are generous.
  - *Other way:* a hint instead of a refusal.
  - *Principle:* AG 24, 25
  - *Look at:* Held calls 9 to 11 already lock the rule itself. L1741 the opposites: the grammar review (`2026-12-21-calls-grammar.md`, 12) says `displayed`, `invisible`, `truthy`, `falsy` are second words for one thing and should go under "one way to write each thing".
  - *Lines:* ph.1 1735-1743, 1747-1749
- **A11 Forms that are refused** (15). A line that could mean two things, or says something nothing reads, is refused with the wording that works (`(no Row) containing …`, `the "A" Button and the "B" Button or 1 second`).
  - *Other way:* read it the likelier way.
  - *Principle:* AG 24; P The grammar
  - *Look at:* L543 only actions may stand beside `->`; L1479 nested steps run where the line ends; L1732 the older wordings that went.
  - *Lines:* lead 33 · 5bb 521 · 5bv 543 · 5am 735-738 · 3t-3 875 · 6a.4 1055 · 5bi 1334 · 3t-2 1479-1480 · 1a 1686 · ph.3b 1732 · 12-16 1841
- **A12 Hints, advice and the writer** (19). Hints only ask and never stop a run; a refusal offers one small change that reads; the writer keeps an untouched line letter for letter.
  - *Other way:* a misspelt type is refused, not asked about.
  - *Principle:* P The grammar ("Hints are editor-only")
  - *Lines:* lead 29, 55 · 5hi 68 · 5bv 552 · 6b-10 579-580 · 6a.7 654-656 · 6b-1 970 · 6d-1b 1033 · 6d-4 1089 · 3j 1511 · 3m 1534 · 2e 1665 · 1a 1689-1690 · ph.6c.3 1709 · ph.6c.2 1710

**(b) Depends on an earlier answer, or needs a closer look**

- **A1 A thing or name in the check is missing** (13). After 0.1. What is asked about and is not there is a no; a name nothing ever saved stops the line; the others of a list decide where they can; a name that was let go counts as "was there".
  - *Other way:* one answer everywhere: stop, or no.
  - *Principle:* P Never guess; "An empty set is a value"
  - *Look at:* L93 a check of stored data needs no page; L1353 a claim against a text cut with `…` stops.
  - *Lines:* 5hi 69 · 5dh 93 · 5do 114 · 6d-8 160-161 · 6d-9 175 · 5er 1341 · 5cz 1349-1351, 1353 · 5bn 1359, 1365
- **A6 Lists and how-many words in checks** (15). After 0.2. Each item is asked by itself; `is "a" or "b"` compares each; a dropdown's options are one ordered list; an `or` holds when one side does.
  - *Other way:* compare a list as a whole.
  - *Principle:* P The grammar
  - *Lines:* 5fw 288 · 6c-3 323 · 5bb 522 · 6a.7 652 · 6a.2 799-800 · 5b 892-893 · 3t-1 946 · 6a.4 1054 · 5go 1127-1128 · 3l 1527-1528 · ph.6b.4 1713

### B. Finding things

**(a) Quick**

- **B4 Places: near, above, in, after** (17). One rule for checks and descriptions; `above` wants the two to face each other; `near` reaches 300 pixels; a heading holds only what is inside it.
  - *Other way:* the loose reading (anything higher up).
  - *Principle:* P What a person sees ("one predicate"); AG 22
  - *Look at:* L9 is still open by your word: a type may read `above`/`below` its own way once a real case needs it. L880 the 300 pixels.
  - *Lines:* design 9 · 5cx 268 · 5g+5n 848-850 · 3t-3 880 · 3r 934-937 · 3t-1 944-945, 950 · 5bi 1328 · 3h 1501 · ph.6b.4 1697 · ph.3b 1731
- **B6 Grids and column titles** (27). The table, not the screen, says a cell's column; a head drawn as its own table belongs to the rows right under it; a column drawn twice counts once.
  - *Other way:* go by what is drawn where.
  - *Principle:* P Never guess
  - *Look at:* L2752 (bug line): a person sees one Table, `exactly 1 Table` counts two.
  - *Lines:* 3t-1 948-949 · 5ec 1925-1926 · 5ch 1931-1933 · 5bm 1942-1944 · 5hd 2155-2160 · 5dx 2164-2168 · 5bp 2203 · 5ao 2400-2403 · 5ap 2444
- **B7 Frames and the Page** (7). The Page is the tab and all its frames together; an object or embed that shows a page is a Frame.
  - *Other way:* the Page is the top document alone.
  - *Look at:* L43 and L189 are the lead's call on old framesets.
  - *Lines:* lead 43 · 5gn 188-190, 192 · 6a.6 705 · 5go 1131
- **B11 Letters, spaces and lines as shown** (13). Text reads as drawn (capitals by a style, wrapped lines joined, soft hyphens ignored); names are case-sensitive.
  - *Other way:* read the markup.
  - *Principle:* P What a person sees
  - *Lines:* 5dh 91 · 3x 862-865 · 5cd 1222 · 5dn 1229-1230 · 3w 1465 · 3m 1532 · 5m 2028, 2372 · 5x 2318
- **B12 What Pick and the recorder write** (6). A name that finds exactly the element, never `a`; type, then key, then place, position last; nothing is written when nothing names it alone.
  - *Other way:* write a position whenever names fail.
  - *Principle:* P Never guess
  - *Lines:* 4a 1606-1610 · 1e 1630

**(b) Depends on an earlier answer, or needs a closer look**

- **B1 Which words name a control** (41). After 0.3. Its own visible label first, then words close by, then a placeholder; a name only a screen reader hears is marked and not taken in human mode; a label's star or colon does not count.
  - *Other way:* accept `aria-label` and hidden names as Playwright does.
  - *Principle:* P What a person sees; AG 5
  - *Look at:* L2385 (called the most doubtful) a sentence above a form can name its first field; L2423 a box that opens a list is a Dropdown, no Textbox; L2363-L2364 look-alike switches and menu boxes.
  - *Lines:* lead 37 · 5dh 96 · 6d-9 174 · 5g+5n 845 · 3t-3 874 · 3t-1 952-953 · 5bb 2220-2221 · 5cu 2227-2231 · 5f 2308 · 5x 2319 · 5ar 2363-2364 · 5m 2374 · 5v 2378-2385 · 5af 2417-2428 · 5ap 2445-2446
- **B2 What counts as a Text** (15). After 0.3. The innermost element that says all the line asks; counted once; a Text goes by its own words, never a label's or an `aria-label`.
  - *Other way:* every element that holds the words counts.
  - *Principle:* P Never guess
  - *Look at:* L571 parentheses find first, then read.
  - *Lines:* 5dh 95 · 5do 117 · 5cb 273, 275-276, 278 · 5bv 550 · 5bk 566-572 · 3t-3 879
- **B3 Counts in actions, contexts and loops** (12). After 0.2. `in exactly 3 Groups` stops at five, `at most 2` and `any` may be none, `in no Group` is refused, `2 Buttons` waits for two.
  - *Other way:* `exactly 3` takes the first three.
  - *Principle:* P Never guess
  - *Look at:* L1922 `click the "Go" Button in every Group` looks for one button in all groups at once: easy to write by mistake.
  - *Lines:* 5dv 1306 · 3t-2 1488-1489 · 5ec 1919-1924 · 5ch 1930 · 5bm 1938-1939
- **B5 Rows on pages with no table markup** (8). After 0.1, 0.2. Lines and cards drawn as boxes count as Rows; where two lines could be the row, a press stops and says so; `no Row … exists` cannot be asked there.
  - *Other way:* find rows only where the page marks them.
  - *Principle:* P Never guess
  - *Lines:* 5er 1337-1340, 1342 · 5cz 1346-1348
- **B8 Built-in profiles and the Main Area** (9). A platform (Ant Design, Pega …) adds to a type and never replaces it; on platforms with a Main Area a step that names no place looks only there.
  - *Other way:* look outside when the Main Area has nothing by that name.
  - *Principle:* AG 20, 22
  - *Look at:* L2283 is the doubtful one: `click the "Publish" Button` fails in the WordPress editor.
  - *Lines:* 5d 2280-2285 · 5r 2295-2297
- **B9 Filters (`containing …`)** (5). After 0.3. A filter asks all a thing is called and says; `starting with` asks the whole text.
  - *Other way:* a filter asks exactly what a check asks.
  - *Principle:* P What a person sees ("Checks and filters go through one predicate")
  - *Lines:* 6d-8 155-159
- **B10 A thing's value against its words** (21). After 0.3. The value is the thing's own text (`42`), drawn words and hidden parts are not in it, and a drop-down says only what it shows.
  - *Other way:* the value is all a person reads (`42 kg`).
  - *Principle:* P The grammar ("A thing's value is what stands in it")
  - *Lines:* lead 47-49, 51 · 5dz 256, 259 · 5cx 265, 267, 269 · 5cb 277 · 6a.2 797-798 · 3t-1 951 · 5gu 1123 · 5bb 2223 · 5au 2339, 2341-2345

### C. What a person sees

**(a) Quick**

- **C2 Covered, dimmed, scrolled away, turned** (34). Seeing and clicking are two facts: words under a clear link are visible and a click there is refused; a tint of a fifth or more covers (`visibility.veil`); what scrolling reaches is there.
  - *Other way:* only what a click reaches is visible.
  - *Principle:* P What a person sees; AG 22
  - *Look at:* L2326 (most doubtful) a button that fades itself is still clicked; L2354 the one-fifth cut-off.
  - *Lines:* 5gn 191 · 5dz 257 · 5cx 266, 270 · 5cb 272, 274 · 2f 1647-1648 · 5f 2302-2307 · 5x 2312 · 5ah 2324-2327 · 5au 2336-2338 · 5p 2353-2359 · 5m 2368-2371, 2373

**(b) Depends on an earlier answer, or needs a closer look**

- **C1 Words, colours and grounds that hardly show** (20). After 0.1. Words in no colour or in the colour of their ground are not there; anything that cannot be told (gradient, picture, other frame) counts as seen.
  - *Other way:* say "can't tell".
  - *Principle:* P What a person sees; P Never guess
  - *Lines:* 5dh 90 · 5do 119 · 5es 531-532 · 5dj 537, 539 · 5bv 548-549 · 5gu 1122, 1124 · 5go 1132 · 5gb 1137 · 5bb 2216-2218 · 5cu 2232 · 5ah 2328, 2330-2332
- **C3 Ticked, empty, disabled** (11). After 0.3. A box is `"true"`, `"false"` or partly checked; not ticked is empty; a drop-down showing only its prompt is empty; a partly ticked box is neither checked nor unchecked.
  - *Other way:* an unticked box is filled with "false".
  - *Principle:* P What a person sees ("mean the live state a person sees")
  - *Look at:* L869 clickable cards get no `clickable` line; the builder recommends telling them by the hand pointer.
  - *Lines:* 5ca 219-220 · 6b-12 374, 380-381 · 5g+5n 846 · 3x 869 · 5b 891 · ph.1 1744-1746

### D. Acting

**(a) Quick**

- **D1 Where a press lands** (18). On the thing's own words when something else sits in its middle, on the part that shows when it is half covered, on the drawing of a hidden checkbox.
  - *Other way:* always the middle, as Playwright does.
  - *Principle:* AG 5
  - *Look at:* L2313 (most doubtful) pressing the visible part; L2667, last pass's point 5: a card taller than the window is still pressed in its middle, on whatever button is there; the pass recommends the words (its points 6, 8 and 9 are small leftovers).
  - *Lines:* 5dz 254-255, 258 · 5cx 261-264 · 6b-12 379 · 5bv 544 · 6b-5 681 · 5eg 755 · 5go 1129-1130 · 5bp 2204 · 5x 2313-2314 · 5ao 2404 · bug 5dz 2667
- **D2 Typing into fields, masks and dates** (32). `enter` types at the end, `set` must end up holding the value or fails; typed text is read back and typed once more slowly if letters are lost; dates are typed part by part.
  - *Other way:* type once and trust the page.
  - *Principle:* P Never guess; AG 5
  - *Look at:* L2395 a date field that empties itself passes with a note; L2317 typing a from-to range is not built.
  - *Lines:* 5gz 234-239 · 5dy 241-246 · 5ct 248-250 · 5eg 754 · 5bn 1363-1364 · 3t-2 1482-1483 · 5bb 2219 · 5x 2315-2317 · 5aa+5aj 2389-2396
- **D3 Drop-downs** (27). A drawn drop-down is one Dropdown; `set` and `select` open it and press the option as a person does; `set` on a list of several leaves only that option.
  - *Other way:* `set` adds to what is chosen.
  - *Principle:* AG 5, 16
  - *Look at:* L2195 `set` keeps a text that is not on the list where the page lets it stand.
  - *Lines:* 5bb 520, 2222 · 6a.7 643 · 6b-9 667 · 5bp 2194-2202 · 5cu 2233-2234 · 5r 2291-2294 · 5ap 2432-2439
- **D4 Paste** (11). PlayBlocks tells the page of the paste itself and never touches the computer's clipboard; a paste that visibly does nothing for a second fails.
  - *Other way:* use the real clipboard; let it pass.
  - *Principle:* AG 5; P The composite and capture ("anything a page could notice is opt-in")
  - *Lines:* 5cd 1216 · 5dn 1225-1228 · 5gs 1233-1238
- **D5 Dialogs** (24). An answer belongs to the line that says it, a line fails when no Dialog came, and a Dialog no line speaks of is dismissed as Playwright does.
  - *Other way:* answers wait for any later Dialog.
  - *Principle:* P Never guess
  - *Look at:* L528 a test's own Dialog listener goes first; L171 an Alert is always the page's.
  - *Lines:* 5hk 61-62 · 5do 118 · 6d-9 166-171 · 6d-6 177 · 5es 524-530 · 5dj 534-536 · 5bv 545 · 6a.6 707 · 5aw 788 · 5s 1428
- **D7 Intrusiveness levels** (15). Steps work at `isolated`; the clock and canvas text need `page`, made-up answers `anything`; canvas text is off by default; a refusal names who set the level.
  - *Other way:* default to `outside`, or to `page`.
  - *Principle:* AG 19. L1693 rewrote the live-page line of `docs/principles.md` "for Dan to read"
  - *Look at:* L1857 `E_TIER` still uses the word "tier", against held call 82, which you locked; the capture review proposes `E_SURFACE`.
  - *Lines:* ph.6b.4 1693-1694 · ph.4 1857-1865, 1868-1871
- **D8 Verbs and keys** (12). An outcome verb does each of a set and says why it cannot; `use` needs a usable thing; going back with no page fails; one mouse for the whole test.
  - *Other way:* do nothing quietly.
  - *Principle:* P The grammar ("outcome verbs name an end state")
  - *Lines:* 5hk 64 · 5az 561 · 6b-5 680 · 5g+5n 854-857 · 5b 890, 894-895, 898 · 3r 941

**(b) Depends on an earlier answer, or needs a closer look**

- **D6 Human, fallback and full mode** (10). After 0.1. `full` reaches what nobody sees but still presses nothing covered or switched off; `fallback` steps in only where a person sees none of it; an input is never given twice.
  - *Other way:* `full` presses anything; `fallback` counts hidden ones too.
  - *Principle:* AG 5, 6, 19; P What a person sees
  - *Look at:* L131 a wait for something to go ends when no person sees it, in every mode.
  - *Lines:* 6d-10 131-137 · 6d-4 1081-1082 · ph.6b.4 1698

### E. Saved names, flows and data

**(a) Quick**

- **E2 A name can't stand in for words of the line** (4). A kept element is never read as words (`no {{b}}` is refused, `none of {{b}}` offered), and a text cannot name an unknown type.
  - *Other way:* fill it in as text.
  - *Principle:* P The grammar ("a reference holds an object, never words")
  - *Lines:* 5fk 108-111
- **E5 Saving, changing, forgetting** (12). Names are plain and explicit (`set "{{n}}" to 5` is refused); what cannot be kept whole is refused, never half saved; `set` finds the value where a read would.
  - *Other way:* be lenient about names in quotes.
  - *Principle:* P The grammar ("Keys are always explicit")
  - *Lines:* 5en 303 · 6a.7 653 · 6b-5 675-676 · 6b-3a 692 · 6a.6 699 · 6a.3 824 · 6b-1 963-964 · 3q 1113 · 5bi 1333 · 5cz 1352
- **E7 Templates and worked-out values** (29). A value from async code is one for the whole phrase, a plain function runs at each read; an unreadable reference always stops, a missing one follows the `unresolved` setting; `check` only asks about unknown names.
  - *Other way:* one value for the whole test.
  - *Principle:* AG 23; P Values
  - *Look at:* L1299 against L470 and L1300: `"{{n}} {{n}}"` gives `1 2` from a plain function and one value twice from an async one.
  - *Lines:* lead 44 · 6c-10 231-232 · 6b-12 378, 384 · 6c-8 463 · 6c-5 468, 470 · 6c-2 479, 483 · 6b-9 666 · 6b-5 678-679 · 3t-3 876-877 · 5dv 1299-1300 · 5er 1343 · 5cz 1355 · 5bn 1367 · 3t-2 1487 · 3h 1499-1500 · 3j 1510, 1514 · 3g 1586 · ph.3c 1769-1771

**(b) Depends on an earlier answer, or needs a closer look**

- **E1 Kept things in every slot** (37). After 0.4. A kept thing is that very element wherever a thing is asked for, on its own page only; its parts are as saved; on another page or test it is not looked up by its words.
  - *Other way:* find it by its description anywhere.
  - *Principle:* P The grammar ("What is kept says which moment it is of")
  - *Look at:* L938 and L1314 say different things about a kept thing on another page: read them together.
  - *Lines:* lead 40 · 5do 116 · 6d-9 172 · 6d-6 183 · 5ct 251-252 · 6b-12 377 · 5ei 516 · 6b-6 589 · 5am 740-741 · 5eg 756 · 6a.3 817, 819-822 · 5aq 834-835 · 5g+5n 839-842, 844 · 3r 938-939 · 6a design 1059 · 5dv 1310-1311 · 5cf 1314-1318 · 5cz 1356 · 5d 2286-2287
- **E3 `it` and `them`** (40). After 0.4. `it` as a value is what the last phrase gave, `it` as a thing is the last thing acted on; a phrase that gives nothing leaves nothing; `it` with a filter narrows it.
  - *Other way:* `it` is always the last thing.
  - *Principle:* P The grammar
  - *Lines:* 6c-13 396-401 · 6c-6 405-407 · 6a.7 658 · 6b-9 665 · 6b-5 670-674 · 6b-3a 684-691, 693-696 · 5am 730-734 · 6a.2 801 · 5aq 832 · 3q 1114 · 5dv 1312 · 5bi 1327 · 1a 1688 · ph.6b.5 1712
- **E4 Names that hold several** (21). After 0.4, 0.2. After a how-many word or in a loop: everything saved under the name; alone: the last; gone ones are skipped with a log line.
  - *Other way:* always the last save only, or always all.
  - *Principle:* P The grammar
  - *Look at:* L1307 `contains {{$all(names)}}` is refused and `any of` offered.
  - *Lines:* 5en 299-302, 304 · 5cg 309-312 · 6a.7 648-650 · 6b-9 662-663 · 6b-5 677 · 6a.6 700-701 · 5dv 1307 · 5cz 1354 · 5bn 1360-1361
- **E6 `given` lines** (17). After 0.4, 0.1. A given name is looked for afresh each time the step uses it; a missing given thing is a no in a condition, a missing given value stops.
  - *Other way:* look once, when the line is read.
  - *Principle:* AG 23
  - *Look at:* L742 on a live session the name stays until the session ends.
  - *Lines:* 6a.8 623-628, 631-634 · 6a.7 639-641 · 6b-9 660 · 5am 742 · 6d-4 1084 · 5s 1427
- **E8 What a flow is handed** (21). After 0.6. A flow declares its inputs; undeclared or missing ones are refused; `null` may be left out; a default may name another input.
  - *Other way:* pass anything, warn.
  - *Principle:* P Values (flows)
  - *Lines:* 5hj 337-339 · 6b-8 344 · 6c-2 482 · 6b-10 577, 581-583 · 6b-6 593-594 · 6b-2 973, 975-982 · 3l 1529
- **E9 Where a save goes, keys and isolation** (25). After 0.6. A plain save goes to the test, a key gives a run its own map, `isolated` closes a flow, a loop pass is its own group.
  - *Other way:* a flow keeps its saves to itself unless told otherwise.
  - *Principle:* P Values (flows); AG 15
  - *Lines:* 5hi 71-72 · 6c-13 402 · 6b-10 574-576 · 6b-1 957-962, 965-967 · 6b-2 974, 983-984 · 1b 1678 · 5t 2016-2021
- **E10 The ledger as a map** (12). After 0.6. It keeps text or JSON, is never filled as a template, refuses secrets and parts, and adds all of a save or none.
  - *Other way:* keep types; allow changes.
  - *Principle:* AG 15; P Records
  - *Lines:* 6b-3b 598-608, 610
- **E11 Is it still the same thing?** (37). After 0.5. A row is told by its key, else by the first words that set it apart; a dialog by its heading, never its id; a button by its words and its place in the row; what cannot be told stops.
  - *Other way:* follow the element wherever it goes; or match by description.
  - *Principle:* P Never guess ("A signature never rests on one attribute")
  - *Look at:* L751 and L771 (the price: a row whose first word is its state is lost when that state changes); L1829 the trusted attributes, in order.
  - *Lines:* 5eg 746-748, 750-753 · 5bx 760-768 · 5bg 771-774 · 5aq 829-831 · 5gx 1287-1293, 1295 · 5dv 1308-1309 · 5bn 1362 · ph.6b.4 1700 · 12-18 1829 · 12-17 1830

### F. Loops, waits and the past

**(a) Quick**

- **F2 Loop and time limits** (11). 1,000 passes or 10 minutes ends any loop (`loop limit`); a time limit stops the test whatever mode word stands in front, but never cleanup.
  - *Other way:* no limit on loops in a line.
  - *Principle:* AG 22
  - *Lines:* 6b-14 74-80 · 6d-7 147-149 · 3t-1 947
- **F3 What a wait waits for** (37). Quotes wait for a value, no quotes for a thing; a wait for a download or request counts from the last phrase that worked the page; `or 5 seconds` gives false.
  - *Other way:* count from the start of the line.
  - *Principle:* P Never guess
  - *Look at:* L777 a wait for a misspelt Loading mark passes at once (take it with 0.1); L138 5 seconds on a session, 30 in a test (see bug L2692).
  - *Lines:* 6d-10 138 · 5gn 187 · 5fw 289 · 6b-10 578 · 6b-6 586, 590-592, 595-596 · 6b-3b 612-620 · 5bg 775 · 5aw 777-786 · 6a.4 1050 · 3q 1115 · 5cf 1323-1324 · 5bi 1326 · 3l 1525 · 5m 2030
- **F5 Signals and what "appeared"** (21). The bell notes what newly shows, not clocks or counters; warning signs are found by shape and colour (98 in 100 of the usual icon sets).
  - *Other way:* only dialogs and toasts.
  - *Principle:* P Values ("Signals are passive")
  - *Look at:* L2110 what is not recognised.
  - *Lines:* 5dh 92 · 5ca 222 · 6b-12 382 · 5az 562-563 · 5g+5n 851-853 · 3t-3 882 · 5b 896 · 3d 2053-2055 · 5h 2066-2067 · 5ar 2109-2112, 2114-2115

**(b) Depends on an earlier answer, or needs a closer look**

- **F1 Each of several at its turn** (30). After 0.2, 0.5. One gone at its turn is skipped and logged, one hidden or that could be either of two stops the line, one that reloads is waited for once and done last.
  - *Other way:* skip hidden ones too; wait the full time for each.
  - *Principle:* P Never guess ("could be either of two elements")
  - *Lines:* 5fw 281-283, 285-287 · 5em+5ft 292-296 · 5cp 504-511 · 5ei 513-515 · 5bb 518-519 · 5cu 554-555 · 5g+5n 843 · 6d-4 1086 · 3q 1112 · 5bn 1366
- **F4 Checks of the past** (35). After 0.1, 0.5. The same check asked of every moment since the step before; `was not` means at no moment; place words like `above` are refused; it says "cannot tell" when it cannot.
  - *Other way:* keep only a list of what appeared.
  - *Principle:* P Never guess; P What a person sees
  - *Look at:* L2246 a closed popup is not the past of its page; L2247 and L2257 say what it costs a big page.
  - *Lines:* 5do 113, 115, 120 · 5cb 279 · 5bv 542 · 5am 739 · 6a.4 1049 · 5dv 1297 · 5gj 2178 · 5ag 2238-2242, 2244-2247 · 5bc 2251-2257 · 5w 2261-2266 · 5au 2346-2349

### G. Definitions, profiles, settings

**(a) Quick**

- **G3 Your own element types** (15). A project's type is whatever its rule finds, the page itself included; built-in types never take the page; `above: true` keeps the rest of the type.
  - *Other way:* the page never counts as a type.
  - *Principle:* AG 20, 22
  - *Look at:* L89 states a type does not define still go by markup.
  - *Lines:* 5dh 89 · 5hf 98-100 · 6c-1b 492-496 · 6a.8 637 · 6a.2 805 · 3x 868 · ph.3b 1727 · 5ap 2441-2442
- **G5 Words, meanings and code** (38). One name is one definition; a word with no meaning is refused where it is used; code runs only in a test.
  - *Other way:* let a state and a verb share a name.
  - *Principle:* AG 22; P The grammar
  - *Look at:* L923 is an open question: may a state be called `open` like the verb? L461 recommends a later `await profile('Shop')`.
  - *Lines:* lead 27 · 6c-8 461 · 6c-2 487 · 6c-1b 490-491, 497 · 6a.7 651 · 6c-1a 909-914 · 5z 922-926, 930 · 3r 940 · 6a design 1062 · 5at 1436 · 3l 1519-1524 · 2e 1664 · 1a 1687 · ph.3e 1718-1719, 1721-1725 · 12-17 1831
- **G6 Custom steps** (17). Written `'(send (the "A" Row))'`, always an action, slots typed, read letter for letter, never run on a live session.
  - *Other way:* allow them as values in checks.
  - *Principle:* AG 8, 17, 22
  - *Lines:* 5gn 194 · 6c-3 314-322, 325 · 6c-6 409-414
- **G7 Editing, copying, switching off** (20). A change that would stop any profile is taken back; a copy brings the code it needs; what is not edited stays byte for byte.
  - *Other way:* save it and mark it red.
  - *Principle:* AG 20, 25; P The Workbench
  - *Lines:* 6c-7 445 · 6c-4 448, 452-458 · 6c-1a 907-908, 915-917 · 5z 929, 931 · 3m 1535-1537 · 12-16 1834
- **G8 Selectors and web components** (21). CSS and XPath find what a browser finds, in frames and shadow roots too; what a kept page cannot say (`:hover`, `[onclick]`) is refused.
  - *Other way:* answer "not found".
  - *Principle:* P Never guess
  - *Look at:* L196 a copied `body > ul` can match a frame's too and stops; L213 a CSS reader of PlayBlocks' own (350 lines).
  - *Lines:* 5gn 193 · 6c-12 196-198, 202 · 6c-14 204-209 · 6c-9 211-216 · 6c-11 433-434 · 6c-7 436-437
- **G10 The design of definitions** (9). One call `define(kind, name, parts)`, a file each in `profiles/default`, users with no special fields, verbs written as steps.
  - *Other way:* a function per kind.
  - *Principle:* AG 20, 22, 25
  - *Look at:* L1828 and L1833 are long paragraphs that hold dozens of small calls each.
  - *Lines:* 6c design 1591-1596, 1598 · rm.2b 1828 · 12-17 1833

**(b) Depends on an earlier answer, or needs a closer look**

- **G1 What stops when something in the project is wrong** (10). Three answers live side by side: a wrong definition stops every run, used or not (L489, L1530); a flow file that does not load is a warning (L340); a code file that cannot run stops only the line that reads it (L462).
  - *Other way:* one rule: stop only what uses it, and let `check` list the rest.
  - *Principle:* AG 22, 24
  - *Look at:* Decide this one first in the chat.
  - *Lines:* 6d-10 140 · 5hj 340 · 6c-7 438 · 6c-8 462 · 6c-5 472 · 6c-1b 489 · 5z 919 · 3r 942 · 6d-3 1095 · 3l 1530
- **G2 Refused, or only asked about** (30). After G1. What no run could load is refused when written; what a test's own code might still supply (a selector, a role, a type name) is asked about.
  - *Other way:* refuse both.
  - *Principle:* AG 22, 24
  - *Lines:* 6c-16 102-103 · 6c-12 199-201 · 6c-11 426-432 · 6c-7 439-444 · 6c-4 449-451, 459 · 6c-1b 498-499 · 5z 927-928 · 6b-2 986 · 6d-4 1085 · 3z 1583 · 5ap 2443
- **G4 Profiles in force** (23). A profile switched on mid-test brings its guards; a second name in the same block replaces the first; a launch profile stands inside the root's.
  - *Other way:* profiles add up until a group ends.
  - *Principle:* AG 18, 20
  - *Look at:* L142 replace or add; L1069 launch beside root.
  - *Lines:* 6d-10 139 · 6d-7 142-146, 150 · 6c-10 226-230 · 6c-13 393-394 · 6c-6 408 · 6d-5 1069-1075 · 6d-4 1083
- **G9 Settings** (42). A line changes a setting on the nearest block that sets it; a pinned one passes, changes nothing and says so; unknown names are refused; a reference is filled when its block starts.
  - *Other way:* a pinned setting's line fails.
  - *Principle:* AG 18, 19
  - *Look at:* L1004 holds 17 small calls; L1878 (in J1) "pin" means two things, for you to name; L2560 (bug) a service block drops fields it should inherit.
  - *Lines:* 6d-8 164 · 6d-6 184 · 6d design 1004 · 6d-1a 1005-1019 · 6d-1b 1021-1032, 1034-1035 · 6d-4 1077-1080, 1087-1088, 1090 · 2e 1662 · ph.0 1822 · rm.2a 1827

### H. Where a line runs

**(a) Quick**

- **H2 A place leads the line, then the test is back** (43). `in the "Alice" Browser, …` holds for the rest of the line, its colon and the flows it runs; `switch to` stays; two sides in two places say so or are refused.
  - *Other way:* stay where the line ended.
  - *Principle:* AG 16
  - *Look at:* L1998 a flow looks where its line has led.
  - *Lines:* 3t-2 1484-1485 · 5ak 1907-1908 · 5bm 1940 · 5dr 1960-1962 · 5bz 1967-1968 · 5y 1980-1989 · 5ay 1991-1996 · 5z 1998-2005 · 5k 2007-2013 · 5m 2029 · 5ao 2411
- **H4 Who acts** (16). A user is only information; an unknown user stops the step; a line goes by the settings it began with.
  - *Other way:* warn about unknown users.
  - *Principle:* AG 16
  - *Look at:* L474 `I` is nobody.
  - *Lines:* 6c-13 395 · 6c-5 465-467, 469 · 6c-2 474-478, 480-481, 484-485 · 5az 564 · 5r 2298
- **H5 Desktop apps** (18). The app in focus answers, never the page behind it; its window is pictured like a page; a password box's value cannot be told.
  - *Other way:* fall back to the page.
  - *Principle:* AG 1; P What a person sees
  - *Look at:* L2172 a search in an app passes over the password box without saying so; what each picture costs is unmeasured until the Windows run.
  - *Lines:* 5g+5n 859 · 3q 1108-1111, 1117 · 5gh 1177 · 4a 1605 · 1e 1629 · 5bz 1966, 1969-1971 · 5gj 2172 · 5ed 2183 · 5cm 2210-2212
- **H6 The end of a test, and the background** (33). Cleanups all run, failures there fail the test, and what a test left running does nothing once it is over.
  - *Other way:* let leftovers finish quietly.
  - *Principle:* AG 15
  - *Look at:* L1322 a refusal between tests ends the whole run with an error; L1955 no `try` answers for a time limit.
  - *Lines:* 6b-12 383 · 6b-9 661, 664 · 6b-5 669 · 5dv 1301 · 5cf 1321-1322 · 5bi 1329 · 5at 1437 · 3t-2 1481, 1486 · 3h 1498 · 2e 1661 · 5ga 1955 · 5m 2025-2026 · 5ad 2085-2092 · 5as 2096-2103 · 5ao 2410

**(b) Depends on an earlier answer, or needs a closer look**

- **H1 Lines at once share one mouse** (11). Each input is given whole and other lines may come in between two phrases; `;` or `->` keeps two phrases together; a held button keeps the others out.
  - *Other way:* a whole line at a time.
  - *Principle:* AG 16; P Never guess
  - *Look at:* L2702 is a call left to you: should a menu's item stay with the click that opened it when a comma stands between?
  - *Lines:* 5hk 60, 63, 65-66 · 6c-15 82-87 · bug 5hk 2702
- **H3 Where the test is after lines side by side** (14). After H1. When lines at once end in different browsers or tabs, the next line that does not say which is refused.
  - *Other way:* go on where the last one went.
  - *Principle:* P Never guess
  - *Look at:* L53 and L1973 are the ones that turn a passing test red.
  - *Lines:* lead 53 · 5ak 1903-1906, 1909-1910 · 5ec 1927 · 5ba 1973-1978

### I. Secrets

**(b) Depends on an earlier answer, or needs a closer look**

- **I1 What counts as a secret** (35). After 0.7. Anything typed into, or read from, a password, card or code field; anything read out of a secret; not what an expression makes of it.
  - *Other way:* only what a line marks.
  - *Principle:* AG "Run records"; P Values
  - *Look at:* L708 a value kept secret for the run stands in clear in the run's own store while it runs.
  - *Lines:* 6b-3b 609 · 6a.6 708 · 6a.3 814 · 3x 866-867 · 3y 900, 902, 904 · 5gu 1120-1121 · 5gb 1135-1136 · 5ar 1370-1371 · 5al 1396-1397 · 5l 1405-1407, 1409 · 5s 1417, 1419-1421, 1425-1426 · 3w 1455-1457 · 3o 1470 · 3h 1503-1506 · 3a 1641
- **I2 Parts, groups and rare spellings** (43). After 0.7. Eight letters or more with a digit is known in any grouping or capitals; three first letters once a page spells it out.
  - *Other way:* whole values only.
  - *Principle:* P Values ("Masking works by value")
  - *Lines:* 5gb 1138-1139 · 5ew 1142, 1145 · 5fm 1147, 1152 · 5fo 1157-1162 · 5gh 1170-1173 · 5eh 1188-1190, 1192-1194 · 5cw 1199 · 5bw 1209-1212 · 5cd 1223 · 5et 1241 · 5bl 1274-1276 · 5gd 1379-1381 · 3w 1460-1461, 1464 · 3o 1468-1469 · 2f 1649-1651
- **I3 Pictures** (34). After 0.7. The place is painted over; when nobody can tell where it was, the whole picture is grey.
  - *Other way:* keep the picture with a warning.
  - *Principle:* AG "Run records"
  - *Look at:* L1951 every picture of an app is taken twice, secret or not.
  - *Lines:* 3q 1118 · 5gh 1169, 1174-1176 · 5ck 1374-1376 · 5gd 1384-1385 · 5de 1388-1392 · 5al 1394-1395, 1400, 1403 · 5s 1422-1424 · 3w 1462-1463 · 3o 1474-1476 · 5ga 1951-1954, 1956 · 5dr 1958-1959
- **I4 Playwright's trace, attached files** (31). After 0.7. They are rewritten in place once a secret is told; a file nobody can look through is left out.
  - *Other way:* leave Playwright's files alone.
  - *Principle:* P Playwright; AG "Run records"
  - *Look at:* L1154 half-known keys and L1155 a run killed by force: the pass left both to you. L129 and L1181 differ: a trace nobody can read is kept with a warning, any other file is left out.
  - *Lines:* 5dm 124-129 · 5fm 1149-1151, 1153-1155 · 5hb 1164-1167 · 5fh 1179-1183 · 5eh 1186-1187 · 5et 1247 · 3w 1452-1454, 1466 · 3o 1471-1473
- **I5 Names, reports, history and live sessions** (53). After 0.7. Every reply and report is masked at one place; PlayBlocks' own names stay readable; a secret written in the test's own file stays there.
  - *Other way:* mask those names too.
  - *Principle:* AG "Run records"
  - *Look at:* L1197 `records.rerun` refuses a run whose changes held a secret; L1249 what a retry tells later.
  - *Lines:* 5ew 1143-1144 · 5eh 1191 · 5cw 1196-1198, 1200-1203 · 5bw 1205-1207, 1214 · 5cd 1217-1218 · 5et 1242-1243, 1245-1246 · 5cq 1249, 1258 · 5br 1267 · 5bl 1277 · 5bf 1282 · 5bi 1335 · 5ar 1372 · 5al 1398-1399, 1401-1402 · 5l 1410-1413, 1415 · 5e 1439-1450 · 3w 1458-1459 · 3o 1477 · 3h 1507 · 2f 1652

### J. What a run keeps

**(a) Quick**

- **J2 The page and picture of a failure** (41). Read the moment the step fails, before any cleanup; it is the page of the test's first error; another page is told as another.
  - *Other way:* read at the test's end.
  - *Principle:* AG 11
  - *Look at:* L2038 a test that keeps failing pays at most a tenth of its time.
  - *Lines:* 6d-7 151 · 5ca 223 · 6b-1 969 · 5ch 1934-1936 · 5bm 1945-1949 · 5dr 1963-1964 · 5bo 2035 · 5x 2037-2041 · 5t 2043-2045 · 3d 2052, 2056 · 5h 2060-2065 · 5o 2074-2081 · 5ao 2408-2409, 2413
- **J3 How pages and pictures are stored** (43). One tree per page kept as changes, pictures from outside the page, a saved screen compared 70% by meaning and 30% by picture.
  - *Other way:* full copies; a picture-only comparison.
  - *Principle:* P The composite and capture; AG 7
  - *Look at:* L1799 the 70/30 weights are fixed in code, against AG 22.
  - *Lines:* 5cd 1219-1221 · 5dn 1231 · 5bl 1269-1273 · ph.6b.4 1695 · ph.5 1776-1780, 1782-1802 · ph.4 1804-1811 · 3v 2276
- **J4 Who caused a request or a message** (11). The step whose input led to it; a page that asks by itself from its second round on; a toast belongs to the last step that did not find it there.
  - *Other way:* the step that was running.
  - *Principle:* P Never guess
  - *Lines:* 5cq 1250-1252 · 5br 1264 · 1e 1634 · 5bh 1912-1916 · 5bm 1941
- **J5 Error messages** (29). Names the element as a line would, says at most 500 letters of a value and where two long ones part, cuts between words.
  - *Other way:* print everything.
  - *Principle:* P Values; AG 10
  - *Lines:* 5dh 94 · 5ca 221 · 5en 305-306 · 6a.7 657 · 5g+5n 847 · 3t-3 881 · 5bw 1208, 1213 · 5et 1244 · 5cq 1253-1257 · 5br 1260-1263 · 5bf 1279-1281, 1283-1284 · 5cf 1319 · 3m 1533 · 2f 1653 · ph.6b.4 1701 · 5cg 2034
- **J6 Flip book, entities, dashboard** (23). One list of entries everywhere; boxes are drawn only where page and picture are of one moment; one entity counts once across copies.
  - *Other way:* separate lists.
  - *Principle:* AG "Run records"; P Records
  - *Lines:* 4a 1600-1604, 1611-1613 · 4b 1615-1625 · 1e 1628, 1631, 1637 · 5x 2320
- **J7 Files a run writes and reads** (8). A project file runs once per run, a tool reads it anew when it changes; pictures stand once in the output folder.
  - *Other way:* run files again per test.
  - *Principle:* AG 13
  - *Lines:* 6d-8 162-163 · 6d-6 185 · 6c-2 486 · 5aw 787 · 3t-3 878 · 5br 1265-1266

**(b) Depends on an earlier answer, or needs a closer look**

- **J1 What a plain run keeps** (30). `onFailure`: small pictures as things change, a page per step, Chrome's trace ring, about 5% more time; full-size screen only at `dense`.
  - *Other way:* `light` by default.
  - *Principle:* P The composite and capture; AG 12
  - *Look at:* Two locks of yours conflict. The timeline lock says no budget changes what is kept (L2529); held call 72 keeps a step's page only within its time budget. Main follows 72: after one read over 800 ms a test keeps no more pages (L1781).
  - *Lines:* lead 21 · 2e 1663 · 1b 1680 · ph.5 1781 · 1 1876-1884 · 1c 1886-1901 · 5ao 2412

### K. What an agent gets

**(a) Quick**

- **K1 The outline and the glance** (34). Short lines, guesses marked as guesses, only what changed since the agent last looked, half a second for the page to answer.
  - *Other way:* send the page every time.
  - *Principle:* AG 10; P The Workbench and agents
  - *Look at:* L2126 a glance costs about 1.9 s on a page of 18,000 elements.
  - *Lines:* 3t-3 883 · 1e 1632-1633, 1635-1636 · glance 2117-2141 · 5m 2145-2149
- **K2 Agent operations and the guide** (8). Pointers are short and refused when two share one; flags belong to the operation; guide pages are generated.
  - *Other way:* longer ids.
  - *Principle:* AG 9, 10, 25
  - *Lines:* ph.8 1825-1826, 1837 · 3d 2049-2051 · 5h 2068-2069
- **K3 A live session against a test** (8). Answers as a test does; what only a test has is refused in its own words; what one line saves the next reads.
  - *Other way:* a session knows less and says nothing.
  - *Principle:* AG 9, 17
  - *Lines:* 5b 887-889 · 3q 1116 · 5s 1429 · 5x 1545 · 2e 1660 · ph.6b.3 1714
- **K5 What PlayBlocks costs** (38). One read serves the phrases after it for 3 seconds while nothing changed; own cost is shown, and task costs are held to a baseline (10% and 15 tokens).
  - *Other way:* read before each phrase.
  - *Principle:* AG 10; P The program is the design
  - *Lines:* 6d-2 1097-1106 · 3e 2452-2464 · other 2470-2484

**(b) Depends on an earlier answer, or needs a closer look**

- **K4 Long values** (16). After 0.1. A step reads all of a value; a kept page and a reply hold the first 500 letters and stop, not guess, past them.
  - *Other way:* keep everything.
  - *Principle:* AG 10; P Never guess
  - *Lines:* 5ar 2113 · 5gj 2173-2177 · 5ed 2182, 2184-2190 · 5cm 2208-2209

### L. The Workbench

**(a) Quick**

- **L1 What Save writes, undo** (31). Only what was edited changes; a comment belongs to the step beside it; one act is one undo; a name code cannot have stops the save.
  - *Other way:* reformat the file.
  - *Principle:* P The Workbench ("byte for byte")
  - *Look at:* L330 nothing may stand beside an open test; L368 dropping on a filled slot swaps the two.
  - *Lines:* 6b-15 327-335 · 6b-8 343, 345 · 6b-11 362-371 · 6b-7 416-423 · 6a.2 806 · 6b-2 985
- **L2 Flows and paused runs** (22). The run block shows each input of its flow; a paused value is changed where it stands; values nobody reads say so.
  - *Other way:* edit the line only.
  - *Principle:* AG 14; P The Workbench
  - *Lines:* 5hj 341 · 6b-8 346-350 · 6b-4 988-1003
- **L3 Menus, keys, canvas, editors** (43). Menus offer only what the grammar reads there; a project changes commands and keys by definitions; Switch off is in each menu.
  - *Other way:* show everything and refuse later.
  - *Principle:* AG 14, 24, 25
  - *Lines:* lead 28, 31 · 6c-16 104-106 · 6d-7 152 · 6c-3 324 · 6b-8 351-353 · 6d-11 355-360 · 6c-13 403 · 6b-7 424 · 6c-1b 500-501 · 5bv 551 · 3t-3 884 · 5z 920-921 · 5dv 1303 · 5cf 1320 · 5bi 1331-1332 · 5at 1431-1435 · 3j 1512-1513 · 3a 1642 · ph.0 1815-1817, 1819 · ph.8 1838 · 12-17 1839-1840
- **L4 Look and layout** (18). Yours to judge at the screen, not on paper.
  - *Principle:* P The Workbench
  - *Look at:* L2510 is open: do gallery examples run on a page of their own?
  - *Lines:* 3a 1639-1640, 1643-1645 · 2e 1667 · 6b-4 2507 · 1b 2508-2509 · other 2510 · 12-15 2511-2512 · 12-16 2513-2518

### M. Under the hood

**(a) Quick**

- **M1 Engine and code structure** (79). One reader, one finder, one writer, one tree; choices of file layout and naming inside the program.
  - *Principle:* AG 1, 25
  - *Look at:* L1844 asks you a question the capture review already answers with no.
  - *Lines:* 5do 121 · 6b-12 375 · 6c-7 446 · 6c-5 471 · 6a.3 823 · 5aq 833 · 5g+5n 858 · 5b 897 · 5dv 1302 · 5bi 1330 · 5gd 1382-1383 · 1e 1627 · 2e 1656-1659 · 1b 1683-1684 · 1a 1691 · ph.6b.4 1696, 1699, 1702 · ph.6a 1703 · ph.6a.3 1705 · ph.6b.1 1706 · ph.6b.2 1707-1708 · ph.6c.1 1711 · ph.6 1715 · ph.3e 1717, 1720 · ph.3b 1728-1730, 1733 · ph.3a 1751-1756 · ph.3d 1758-1766 · ph.3c 1768, 1772-1774 · ph.0 1821 · rm.2d 1835 · rm.2c 1836 · ph.4 1844-1854 · other 1873-1874 · 5o 2073 · 3v 2270-2275 · 5ap 2440
- **M2 Checks, tests and house rules** (35). `npm run check` holds the rules; every word has a test; no history in docs.
  - *Principle:* AG "Working rules"; P The program is the design
  - *Look at:* L1814: functions only their tests use, keep or delete (`2026-12-21-calls-older.md`, 14, names ten to delete); L1495 two words excused from the coverage rule.
  - *Lines:* 5am 743 · 3t-3 885 · 5z 932 · 4c 1491-1496 · 3j 1509, 1515-1517 · 3z 1582 · 3g 1587 · 2e 1666 · 2a 1669-1676 · 1b 1681-1682 · ph.0 1813-1814, 1818, 1820 · ph.8 1824 · 5hg 2498-2501
- **M3 How the chats work** (13). Names belong to a checkout, claims are refused by push; the lead's housekeeping calls of 2026-12-21.
  - *Principle:* `docs/board/README.md`
  - *Lines:* lead 24-26, 30, 32, 34, 54 · 6a design 1067 · other 2490-2494

### N. Bugs and leftovers

**(a) Quick**

- **N2 Stops, waits or answers unclearly** (113). Loud faults: the test fails or is slow, nothing passes wrongly.
  - *Other way:* fix all.
  - *Principle:* AG 10
  - *Look at:* L2578 a test of 600 steps takes 10 s to open; L2737 a miss in some grids takes 40 to 60 s.
  - *Lines:* bug 5do 2549 · bug 5h 2552 · bug 2556, 2584 · bug 6d-4 2559 · bug 3t-1 2563 · bug 5aq 2565 · bug 5bh 2566 · bug 5bm 2568-2570 · bug 5bp 2572 · bug 5eg 2575 · bug 6b-8 2578 · bug 5bv 2579 · bug 5gu 2586-2588 · bug 6c-15 2591 · bug 5fw 2592 · bug 6c-10 2593 · bug 6c-12 2597 · bug 6b-12 2600-2604, 2606, 2608-2609 · bug 5dz 2612-2619 · bug 5cm 2621 · bug 5gz 2632-2635, 2637 · bug 5er 2641, 2644 · bug 6b-15 2646 · bug 5gj 2648 · bug 5gn 2650-2653 · bug 5gs 2655, 2657-2659 · bug 5gx 2662-2663, 2665 · bug 5go 2670-2672 · bug 6b-3b 2675 · bug 6c-13 2677-2681 · bug 6c-14 2687-2690 · bug 6d-10 2692 · bug 5hk 2703-2704 · bug 5hj 2706-2708 · bug 5es 2710-2717 · bug 5cz 2719, 2721-2722 · bug 6b-14 2726-2728 · bug 6c-16 2731 · bug 6b-9 2733-2734 · bug 5hd 2736-2739 · bug 5ch 2741-2744 · bug 5at 2747 · bug 5ap 2752-2753 · bug 5ag 2754 · bug 5t 2762 · bug 5aw 2767-2768 · bug 6a.6 2771 · bug 5ad 2773 · bug 5cu 2774
- **N4 Lines that look closed on main** (12). Pointers to steps that are built since, and bugs whose fix I can see in the code (read, not run): L2551 and L2759 nested steps of a reused step, L2760 its user, L2770 a name nobody saved.
  - *Other way:* keep them listed.
  - *Principle:* AG "Strike an item in the same commit that closes it"
  - *Look at:* Run each once, then strike.
  - *Lines:* bug 6b-1 2551 · bug 5bs 2580 · bug 6b-7 2581 · bug 5br 2582 · bug 5bb 2583 · bug 5ch 2620 · bug 5ab 2749 · bug 5ac 2750 · bug 2755 · bug 5t 2759-2760 · bug 6a.6 2770
- **N6 Small points kept on review pages** (4). Four lines only point at a pass's page and its small points.
  - *Other way:* move what matters into the bug list and strike the pointers.
  - *Principle:* AG "Design and plan documents"
  - *Lines:* bug 6d-6 2682 · bug 6d-4 2683 · bug 6b-3b 2693 · bug 6b-8 2699
- **N5 Tests that fail now and then, missing guards** (9). Timing on slow machines, put-backs no test notices, and one stale list (`docs/regression/coverage.md`, L2573).
  - *Other way:* fix each.
  - *Principle:* P Machines and safety
  - *Lines:* bug 6d-1b 2558 · bug 6c-1b 2573 · bug 6b-12 2610 · bug 5gd 2628 · bug 5dh 2668 · bug 5cz 2723 · bug 5ch 2745 · bug 5at 2748 · bug 5ar 2757

**(b) Depends on an earlier answer, or needs a closer look**

- **N1 A line passes or acts wrongly** (29). After 0.1 to 0.5 for the rule each breaks. Known and left: a drop or press lost as the page redraws (L2577), a typed `1.234` that becomes 1234 (L2746), `disabled` true of a link (L2571), `.query`/`.live` names lost (L2664), an open editor saving over an outside change (L2730).
  - *Other way:* accept as rare.
  - *Principle:* P Never guess
  - *Look at:* L2550 is marked urgent (a field saved one letter short, in a test that passes); I could not tell by reading whether a later step closed it, so run it first.
  - *Lines:* bug 4b 2550 · bug 6d-1b 2560 · bug 5bp 2571 · bug 5eg 2576-2577 · bug 6c-15 2590 · bug 6c-12 2595-2596 · bug 6b-12 2605, 2607 · bug 5gz 2636 · bug 5dy 2638 · bug 5er 2642-2643 · bug 6b-15 2647 · bug 5gs 2656 · bug 5he 2660 · bug 5gx 2664, 2666 · bug 5hf 2685 · bug 5hi 2696, 2698 · bug 5hk 2701 · bug 5cz 2720, 2724 · bug 6c-16 2730 · bug 6a.8 2746 · bug 5ag 2751 · bug 5aw 2766
- **N3 Secrets left in clear, each rare** (11). After 0.7. Odd drawings, old alphabets, a killed run, a password typed by plain Playwright code (L2761).
  - *Other way:* chase each one.
  - *Principle:* AG "Run records"
  - *Lines:* bug 5fm 2622 · bug 5gd 2624-2627, 2629 · bug 5gh 2630 · bug 6b-3b 2674 · bug 5hi 2695, 2697 · bug 5t 2761

### O. Proof, machines, later

**(a) Quick**

- **O2 Windows runs, attended** (21). Hand checks that wait for your laptop; nothing to approve, only to schedule.
  - *Principle:* P Machines and safety
  - *Look at:* L2961 the first release needs `NPM_TOKEN`; L2964 needs your permission to sign out.
  - *Lines:* win 2953-2973
- **O3 Tech debt** (10). Edge, Firefox, Safari, Mac and Linux desktops wait.
  - *Principle:* AG "What is tested"
  - *Look at:* L2989 queries over everything shown between two steps: yours to investigate.
  - *Lines:* debt 2979-2989
- **O4 Locked by you, still to build** (9). The timeline rules L2528-L2532 are principles in force; left to build: spinner and stamp (L2536), names against Chrome (L2540), the glance on Windows (L2541), a real agent on the tasks (L2545, only when you ask).
  - *Principle:* P The composite and capture
  - *Look at:* L2529 conflicts with held call 72 (see J1).
  - *Lines:* locked 2528-2532, 2536, 2540-2541, 2545

**(b) Depends on an earlier answer, or needs a closer look**

- **O1 Second passes** (120). After 0.8. See the table in chat O.

  | Area | No pass report in Git, judged by the titles of the reports | Passed once, line still open |
  | --- | --- | --- |
  | A | 6b-13 L2789 | 6a.1 and 3z L2920, 3g L2922, phase 6a L2926, phase 1 L2946 |
  | B | **urgent** 5gn L2778, **urgent** 5he L2793, **urgent** 5gu L2799, **urgent** 5go L2800, **urgent** 5er L2801, 6d-8 L2816, 5ec L2825, 5cu L2826 | 5bk L2841, 5r L2870, 5v L2887, 5d L2909, phase 3b L2949 |
  | C | 5x L2868 | 5p L2881, 5f L2895 |
  | D | **urgent** 5gz L2791, **urgent** 5gs L2797, **urgent** 6d-10 L2805, **urgent** 6d-9 L2806, **urgent** 5es L2810, 5bp L2821 | 5aa L2872, 5m L2893, 3t-2 L2940 |
  | E | **urgent** 5hi L2782, **urgent** 5gx L2794, **urgent** 5en L2795, **urgent** 5fk L2807, 5hj L2783, 5eg L2815, 6a.8 L2831, 6a.8 L2832 | 6a.7 L2837, 5bn L2842, 5aq L2849, 6b-1 L2852, 6b-3a L2854, 5g and 5n L2891, 3r L2916 |
  | F | **urgent** 5dv L2785, **urgent** 5gj L2798, **urgent** 5fw L2804, **urgent** 5ft L2812, **urgent** 5ei L2814, 6b-14 L2784, 5do L2822 | 5bb L2836, 5aw L2846, 5w L2866 |
  | G | **urgent** 5hf L2790, **urgent** 6c-14 L2792, **urgent** 6c-13 L2796, 6d-7 L2813, 6c-10 L2828, 6c-10 L2829, 6c-8 L2830 | 5z L2874, phase 2a L2948 |
  | H | **urgent** 5hk L2781 | 5ak L2850, 5y L2864, 5ad L2879, 5k L2897, 3q L2929 |
  | I | **urgent** 5gb L2803, **urgent** 5fo L2809, **urgent** 5et L2811, **urgent** 5ew L2817, **urgent** 5fm L2818, **urgent** 5hb L2819, **urgent** 5fh L2820, **urgent** 5ga L2823, **urgent** 5gd L2835, 5gh L2808, 5al L2848 | 5eh L2824, 5dm L2827, 5br L2838, 5bl L2839, 5bf L2840, 5s L2862, 5l L2889, 3y L2918, 3h L2928, 5e L2931, 3w L2932, 3w L2933, 3o L2934, 3o L2935, 2f L2936 |
  | J | none | 5o L2876, 5t L2883, 5h L2900, 4b L2902, 3v L2907, 4a L2913, 4a L2915, 3d L2937 |
  | K | none | 5b L2911, 3x L2939 |
  | L | **urgent** 6d-11 L2802, **urgent** 6b-15 L2843, 6c-16 L2786 | 6b-7 L2844, 6b-4 L2845, 3a L2930 |
  | M | **urgent** 5hg L2788, 5dh L2787 | 3t-3 L2904, phase 6a L2924, 2e L2938, 2e L2941, 2a L2942, phase 0 L2947 |


## Index: every heading, and where its lines went

In the order of `docs/open-items.md`. A heading with no lines of its own is one long paragraph that holds several small calls.


**Waits on a design: the steps after wave 5**

- L9 (lines right under the section) → B4

**Waits on Dan: judgment calls to go over** › **Decided by the lead on Dan's go, for review**

- L19-55 (lines right under the section) → 0.6 19; 0.8 20, 52; J1 21; 0.2 22, 42; 0.1 23; M3 24-26, 30, 32, 34, 54; G5 27; L3 28, 31; A12 29, 55; A11 33; 0.7 36; B1 37; 0.4 38-39; E1 40; 0.3 41; B7 43; E7 44; H3 53
- L45-51 What a style draws beside a thing's words is heard wherever a line asks what it says (the lead's call, 2026-12-24, and his yes to it for every thing … → 0.3 45-46; B10 47-49, 51; 0.2 50

**Waits on Dan: judgment calls to go over** › **The logic and the grammar engine**

- L59-66 Judgment calls in step 5hk (lines at once: what the pass of 6c-15 found) → H1 60, 63, 65-66; D5 61-62; D8 64
- L67-72 Judgment calls in step 5hi (the ledger, and what a run's tests share, across runs and machines) → A12 68; A1 69; 0.6 70; E9 71-72
- L73-80 Judgment calls in step 6b-14 (a loop in a line is a loop as `repeat` in code is) → F2
- L81-87 Judgment calls in step 6c-15 (lines at once share a page's one mouse and keyboard) → H1
- L88-96 Judgment calls in step 5dh (browser files that failed on main, and what they showed) → G3 89; C1 90; B11 91; F5 92; A1 93; J5 94; B2 95; B1 96
- L97-100 Judgment calls in step 5hf (a project's own type whose rule finds the page itself) → G3
- L101-106 Judgment calls in step 6c-16 (a definition that changes while the Workbench is open, and what a verb's way runs) → G2 102-103; L3 104-106
- L107-111 Judgment calls in step 5fk (what a reference may put in as words of a line) → E2
- L112-121 Judgment calls in step 5do (what a check of the past passes over, a list with one missing, words out of sight) → F4 113, 115, 120; A1 114; E1 116; B2 117; D5 118; C1 119; M1 121
- L122-129 Judgment calls in step 5dm (secrets in Playwright's own trace) → 0.7 123; I4 124-129
- L130-140 Judgment calls in step 6d-10 (what a line does under `humanMode` full and fallback) → D6 131-137; F3 138; G4 139; G1 140
- L141-152 Judgment calls in step 6d-7 (a profile switched on inside a test has its guards) → G4 142-146, 150; F2 147-149; J2 151; L3 152
- L153-164 Judgment calls in step 6d-8 (what a filter reads of a thing, a project's files in a tool, a reference in a run's rows) → 0.3 154; B9 155-159; A1 160-161; J7 162-163; G9 164
- L165-175 Judgment calls in step 6d-9 (what the browser's own dialog said, a pattern after `whose name`) → D5 166-171; E1 172; A5 173; B1 174; A1 175
- L176-185 Judgment calls in step 6d-6 (a filter under the `comparison` setting, the browser's own dialog, the files of a project) → D5 177; A5 178-182; E1 183; G9 184; J7 185
- L186-194 Judgment calls in step 5gn (a page of frames, what goes as it is looked for, a type by its place in the past) → F3 187; B7 188-190, 192; C2 191; G8 193; G6 194
- L195-202 Judgment calls in step 6c-12 (selectors in frames, what no slot takes, code in the wrong place) → G8 196-198, 202; G2 199-201
- L203-209 Judgment calls in step 6c-14 (a thing in a thing, addresses, a component's slots in the past, words asked of components) → G8
- L210-216 Judgment calls in step 6c-9 (a selector finds what a browser finds) → G8
- L217-224 Judgment calls in step 5ca (the rest of what pass 5bq found) → 0.3 218; C3 219-220; J5 221; F5 222; J2 223; A3 224
- L225-232 Judgment calls in step 6c-10 (blocks of two profiles at once) → G4 226-230; E7 231-232
- L233-239 Judgment calls in step 5gz (fields that write a text their own way) → D2
- L240-246 Judgment calls in step 5dy (a typed text read back, and `set` on a field that does not take it) → D2
- L247-252 Judgment calls in step 5ct (where the caret stands before a text goes in, and a kept thing's place) → D2 248-250; E1 251-252
- L253-259 Judgment calls in step 5dz (what stands in the middle of words, places counted from the end, what a frame says) → D1 254-255, 258; B10 256, 259; C2 257
- L260-270 Judgment calls in step 5cx (where a press on words in a place goes, and words out of sight) → D1 261-264; B10 265, 267, 269; C2 266, 270; B4 268
- L271-279 Judgment calls in step 5cb (what counts as a Text that says something, and the words right in a place) → C2 272, 274; B2 273, 275-276, 278; B10 277; F4 279
- L280-289 Judgment calls in step 5fw (a loop over `them`, and so many of a set) → F1 281-283, 285-287; 0.2 284; A6 288; F3 289
- L290-296 Judgment calls in steps 5em and 5ft (each of several at its turn: a loop, `every`, `them`, a repeat group) → 0.2 291; F1 292-296
- L297-306 Judgment calls in step 5en (names that keep several, stored data, places in stacks) → 0.4 298; E4 299-302, 304; E5 303; J5 305-306
- L307-312 Judgment calls in step 5cg (several things kept together under one name) → 0.4 308; E4 309-312
- L313-325 Judgment calls in step 6c-3 (custom steps) → G6 314-322, 325; A6 323; L3 324
- L326-335 Judgment calls in step 6b-15 (what the Workbench writes is what it shows) → L1
- L336-341 Judgment calls in step 5hj (references in a flow's defaults and sets, flow files that do not load, what covers a value of a paused run) → E8 337-339; G1 340; L2 341
- L342-353 Judgment calls in step 6b-8 (what a flow declares, what a paused run holds, a file's own layout, long tests in the Workbench) → L1 343, 345; E8 344; L2 346-350; L3 351-353
- L354-360 Judgment calls in step 6d-11 (the settings of a `whenever` block, and switching blocks off, in the Workbench) → L3
- L361-371 Judgment calls in step 6b-11 (what an edit in the Workbench leaves as it is) → L1
- L372-384 Judgment calls in step 6b-12 (a type's own way a state shows, `the first 2`, a kept thing among others, what a failed check says, whose a request is) → 0.3 373; C3 374, 380-381; M1 375; 0.2 376; E1 377; E7 378, 384; D1 379; F5 382; H6 383
- L385-391 Judgment calls in step 6b-13 (a kind that is a tag several value types carry: an input's, a slot's of a line or of a custom step, what a definition … → A7
- L392-403 Judgment calls in step 6c-13 (a line's own profile, what a step or a flow gives back) → G4 393-394; H4 395; E3 396-401; E9 402; L3 403
- L404-414 Judgment calls in step 6c-6 (what a custom step gives back, a line's own profile, steps in definitions' code) → E3 405-407; G4 408; G6 409-414
- L415-424 Judgment calls in step 6b-7 (what the Workbench saves, undoes and does again) → L1 416-423; L3 424
- L425-434 Judgment calls in step 6c-11 (what the pass of 6c-7 found of definitions) → G2 426-432; G8 433-434
- L435-446 Judgment calls in step 6c-7 (what the pass of 6c-4 found) → G8 436-437; G1 438; G2 439-444; G7 445; M1 446
- L447-459 Judgment calls in step 6c-4 (what the pass of 6c-1a and 6c-1b found) → G7 448, 452-458; G2 449-451, 459
- L460-463 Judgment calls in step 6c-8 (code read first) → G5 461; G1 462; E7 463
- L464-472 Judgment calls in step 6c-5 (who acts) → H4 465-467, 469; E7 468, 470; M1 471; G1 472
- L473-487 Judgment calls in step 6c-2 (users) → H4 474-478, 480-481, 484-485; E7 479, 483; E8 482; J7 486; G5 487
- L488-501 Judgment calls in step 6c-1b (element and value types, named selectors, tree corrections and template functions as definitions; the one editor) → G1 489; G5 490-491, 497; G3 492-496; G2 498-499; L3 500-501
- L502-511 Judgment calls in step 5cp (`them` and `it` over several things) → 0.2 503; F1 504-511
- L512-516 Judgment calls in step 5ei (`them` where the page goes on changing) → F1 513-515; E1 516
- L517-522 Judgment calls in step 5bb (what `them` is after several, and the small points of pass 5av) → F1 518-519; D3 520; A11 521; A6 522
- L523-532 Judgment calls in step 5es (whose answer a Dialog has, and words on a frame, a dialog and a blend) → D5 524-530; C1 531-532
- L533-539 Judgment calls in step 5dj (what words stand on, and an answer made ready for a Dialog) → D5 534-536; C1 537, 539; 0.1 538
- L540-552 Judgment calls in step 5bv (checks and gestures that passed wrongly) → 0.4 541; F4 542; A11 543; D1 544; D5 545; 0.1 546-547; C1 548-549; B2 550; L3 551; A12 552
- L553-555 Judgment calls in step 5cu (so many things in a drag) → F1
- L556-564 Judgment calls in step 5az (what a comparison is) → 0.1 557; A4 558-559; A5 560; D8 561; F5 562-563; H4 564
- L565-572 Judgment calls in step 5bk (a Text whose words run over elements in it) → B2
- L573-583 Judgment calls in step 6b-10 (what a run does with the context it is passed, and what the pass of 6b-6 found of waits and runs) → E9 574-576; E8 577, 581-583; F3 578; A12 579-580
- L584-596 Judgment calls in step 6b-6 (what a flow is handed, a run left for the end, waits) → A7 585; F3 586, 590-592, 595-596; 0.6 587-588; E1 589; E8 593-594
- L597-610 Judgment calls in step 6b-3b, the ledger as a map (`save … to the ledger`, `{{ledger: …}}`, `is saved`) → E10 598-608, 610; I1 609
- L611-620 Judgment calls in step 6b-3b, part 5 (a wait for a value) → F3
- L621-637 Judgment calls in step 6a.8 (what a given line reaches, names of several things, what is not there, numbers in a locale's way) → 0.4 622; E6 623-628, 631-634; A2 629-630; A3 635-636; G3 637
- L638-658 Judgment calls in step 6a.7 (the rest of what the 6a passes found) → E6 639-641; 0.3 642; D3 643; A2 644-646; A3 647; E4 648-650; G5 651; A6 652; E5 653; A12 654-656; J5 657; E3 658
- L659-667 Judgment calls in step 6b-9 (what pass 5bu found) → E6 660; H6 661, 664; E4 662-663; E3 665; E7 666; D3 667
- L668-681 Judgment calls in step 6b-5 (what the 6b passes found) → H6 669; E3 670-674; E5 675-676; E4 677; E7 678-679; D8 680; D1 681
- L682-696 Judgment calls in step 6b-3a (`get`, and `it` as a value) → 0.4 683; E3 684-691, 693-696; E5 692
- L697-711 Judgment calls in step 6a.6 (lines that pass and say what is not so) → 0.4 698, 703; E5 699; E4 700-701; A4 702, 704, 710; B7 705; 0.1 706; D5 707; I1 708; A5 709; A7 711
- L712-728 Judgment calls in step 6a.5 (slots) → A7
- L729-743 Judgment calls in step 5am (what narrows `it`, a group and `of`) → E3 730-734; A11 735-738; F4 739; E1 740-741; E6 742; M2 743
- L744-756 Judgment calls in step 5eg (the next one written into the same element, and what is drawn away while it is given its input) → 0.5 745, 749; E11 746-748, 750-753; D2 754; D1 755; E1 756
- L757-768 Judgment calls in step 5bx (a kept thing taken for another) → 0.5 758-759; E11 760-768
- L769-775 Judgment calls in step 5bg (a place that has gone, and a wait for several) → 0.5 770; E11 771-774; F3 775
- L776-788 Judgment calls in step 5aw (what a wait waits for) → F3 777-786; J7 787; D5 788
- L789-806 Judgment calls in step 6a.2 (members) → A9 790-796, 802-804; B10 797-798; A6 799-800; E3 801; G3 805; L1 806
- L807-824 Judgment calls in step 6a.3 (values kept) → A4 808-813, 815; I1 814; 0.4 816, 818; E1 817, 819-822; M1 823; E5 824
- L826-835 Judgment calls in step 5aq (a place in front of a line, and what a press was on) → 0.5 827-828; E11 829-831; E3 832; M1 833; E1 834-835
- L836-859 Judgment calls in steps 5g and 5n (lines that found, named or acted wrongly) → 0.5 837; 0.4 838; E1 839-842, 844; F1 843; B1 845; C3 846; J5 847; B4 848-850; F5 851-853; D8 854-857; M1 858; H5 859
- L860-869 Judgment calls in step 3x (the rest of what pass 3s found) → 0.3 861; B11 862-865; I1 866-867; G3 868; C3 869
- L870-885 Judgment calls in step 3t-3 (what the passes of steps 3e, 3j, 3l, 4c and 5a found) → 0.1 871; 0.2 872-873; B1 874; A11 875; E7 876-877; J7 878; B2 879; B4 880; J5 881; F5 882; K1 883; L3 884; M2 885
- L886-898 Judgment calls in step 5b (the rest of what the passes of step 2c found) → K3 887-889; D8 890, 894-895, 898; C3 891; A6 892-893; F5 896; M1 897
- L899-905 Judgment calls in step 3y (a secret read as another kind of value) → I1 900, 902, 904; 0.7 901, 903; A3 905
- L906-917 Judgment calls in step 6c-1a (one definition to a file: the shape, and a profile's own words) → G7 907-908, 915-917; G5 909-914
- L918-932 Judgment calls in step 5z (a project's own definitions that stop every test) → G1 919; L3 920-921; G5 922-926, 930; G2 927-928; G7 929, 931; M2 932
- L933-942 Judgment calls in step 3r (a loop's kept element, the place words, `act check`, a type that is refused) → B4 934-937; E1 938-939; G5 940; D8 941; G1 942
- L943-953 Judgment calls in step 3t-1 (lines that found or read the wrong thing) → B4 944-945, 950; A6 946; F2 947; B6 948-949; B10 951; B1 952-953
- L954 Judgment calls in step 6b's design (`docs/review/2026-12-21-6b-design.md`, section 11, 23 calls) → 0.6
- L955-970 Judgment calls in step 6b-1 (one kind of map, one look-up, and where a save goes) → 0.6 956, 968; E9 957-962, 965-967; E5 963-964; J2 969; A12 970
- L971-986 Judgment calls in step 6b-2 (a flow's key, isolation and declared inputs) → 0.6 972; E8 973, 975-982; E9 974, 983-984; L1 985; G2 986
- L987-1003 Judgment calls in step 6b-4 (saving and flows in the Workbench) → L2
- L1004 Judgment calls in step 6d's design (`docs/review/2026-12-21-6d-design.md`, section 12, 17 calls) → G9
- L1005-1019 Judgment calls in step 6d-1a (settings given by references, `{{settings: waitTime}}`, when a setting is read) → G9
- L1020-1035 Judgment calls in step 6d-1b (a setting changed by a line) → G9 1021-1032, 1034-1035; A12 1033
- L1036-1055 Judgment calls in step 6a.4 (values built and found) → A8 1037-1044, 1051-1053; A4 1045-1048; F4 1049; F3 1050; A6 1054; A11 1055
- L1056-1067 Judgment calls in step 6a's design (`docs/review/2026-12-21-6a-design.md`, section 13) → A4 1057, 1060, 1063, 1066; A9 1058; E1 1059; A3 1061; G5 1062; A8 1064; A7 1065; M3 1067
- L1068-1075 Judgment calls in step 6d-5 (a profile's settings and its body go together) → G4
- L1076-1090 Judgment calls in step 6d-4 (the settings on a live session, `humanMode`, what a `whenever` line's options do, the settings panel) → G9 1077-1080, 1087-1088, 1090; D6 1081-1082; G4 1083; E6 1084; G2 1085; F1 1086; A12 1089
- L1091-1095 Judgment calls in step 6d-3 (a profile's body in a project that is not a module, the `comparison` setting in every check) → A5 1092-1094; G1 1095
- L1096-1106 Judgment calls in step 6d-2 (PlayBlocks' own cost, shown) → K5
- L1107-1118 Judgment calls in step 3q (lines over a desktop app) → H5 1108-1111, 1117; F1 1112; E5 1113; E3 1114; F3 1115; K3 1116; I3 1118
- L1119-1124 Judgment calls in step 5gu (words a style draws as dots, which elements are Texts, a gradient that fills its box) → I1 1120-1121; C1 1122, 1124; B10 1123
- L1125-1132 Judgment calls in step 5go (one in every one of several, things with no box of their own, the field of a label, drawings, what the mouse shows) → 0.2 1126; A6 1127-1128; D1 1129-1130; B7 1131; C1 1132
- L1133-1140 Judgment calls in step 5gb (a secret in parts, a password box's words, words on a sheet of their colour, colours in a line) → 0.3 1134; I1 1135-1136; C1 1137; I2 1138-1139; A2 1140
- L1141-1145 Judgment calls in step 5ew (a secret in the library's history, and one cut into elements) → I2 1142, 1145; I5 1143-1144
- L1146-1155 Judgment calls in step 5fm (what was left of secrets in Playwright's trace, and in the record beside it) → I2 1147, 1152; 0.7 1148; I4 1149-1151, 1153-1155
- L1156-1162 Judgment calls in step 5fo (a key in groups that a page says in one place alone, that the watch cuts or that a page writes letter by letter; rare … → I2
- L1163-1167 Judgment calls in step 5hb (a file that a test wrote into its own output folder and attached) → I4
- L1168-1177 Judgment calls in step 5gh (rare writings of a secret; a secret in an app that tells no place; what moves in a page) → I3 1169, 1174-1176; I2 1170-1173; H5 1177
- L1178-1183 Judgment calls in step 5fh (a long text in attached JSON, a text with bytes in it that are none, a file nobody may write to) → I4
- L1184-1194 Judgment calls in step 5eh (secrets in attached files, as numbers, over a socket, said in groups, cut in their middle) → 0.7 1185; I4 1186-1187; I2 1188-1190, 1192-1194; I5 1191
- L1195-1203 Judgment calls in step 5cw (a secret as an address, markup or quotes write it, in boxes nobody typed in, at the watch's cut) → I5 1196-1198, 1200-1203; I2 1199
- L1204-1214 Judgment calls in step 5bw (secrets that are names, cut in a value or by Playwright, in boxes of a page, and in what a paused run writes) → I5 1205-1207, 1214; J5 1208, 1213; I2 1209-1212
- L1215-1223 Judgment calls in step 5cd (secrets in the shards' report and in what a test prints, a screen checked by how it looks, a paste) → D4 1216; I5 1217-1218; J3 1219-1221; B11 1222; I2 1223
- L1224-1231 Judgment calls in step 5dn (a paste where a person types, soft hyphens in a list and in a text, groups of a secret) → D4 1225-1228; B11 1229-1230; J3 1231
- L1232-1238 Judgment calls in step 5gs (a paste a page is told of) → D4
- L1239-1247 Judgment calls in step 5et (what a run keeps of a secret in part, and what an earlier try kept of one) → 0.7 1240; I2 1241; I5 1242-1243, 1245-1246; J5 1244; I4 1247
- L1248-1258 Judgment calls in step 5cq (what a failed check says of long values and long lists, a page that asks by itself, a secret that only a later try tells) → I5 1249, 1258; J4 1250-1252; J5 1253-1257
- L1259-1267 Judgment calls in step 5br (a secret in a file's name, how long a failed check's message is, who started a request) → J5 1260-1263; J4 1264; J7 1265-1266; I5 1267
- L1268-1277 Judgment calls in step 5bl (what Playwright cuts of a secret, a mask's time, a secret in a screen block's file or said again by a page) → J3 1269-1273; I2 1274-1276; I5 1277
- L1278-1284 Judgment calls in step 5bf (a text is masked, then cut) → J5 1279-1281, 1283-1284; I5 1282
- L1285-1295 Judgment calls in step 5gx (a kept thing in a list drawn anew, or drawn with no keys) → 0.5 1286, 1294; E11 1287-1293, 1295
- L1296-1303 Judgment calls in the last part of step 5dv (the past of what is gone, what the project's code gives, walk blocks) → F4 1297; 0.5 1298; E7 1299-1300; H6 1301; M1 1302; L3 1303
- L1304-1312 Judgment calls in step 5dv (a kept thing, and `it`, is itself or nothing) → 0.1 1305; B3 1306; E4 1307; E11 1308-1309; E1 1310-1311; E3 1312
- L1313-1324 Judgment calls in step 5cf (what pass 5bt found) → E1 1314-1318; J5 1319; L3 1320; H6 1321-1322; F3 1323-1324
- L1325-1335 Judgment calls in step 5bi (the rest of what pass 5bd found) → F3 1326; E3 1327; B4 1328; H6 1329; M1 1330; L3 1331-1332; E5 1333; A11 1334; I5 1335
- L1336-1343 Judgment calls in step 5er (rows with no markup in every ordinary list, a misspelt name in the words of a thing) → B5 1337-1340, 1342; A1 1341; E7 1343
- L1344-1356 Judgment calls in step 5cz (a row with no markup, questions about a name, cut names, what `check` knows of names) → 0.2 1345; B5 1346-1348; A1 1349-1351, 1353; E5 1352; E4 1354; E7 1355; E1 1356
- L1357-1367 Judgment calls in step 5bn (names nothing was saved as, loops over a saved name, a thing named by its place, a field that takes nothing) → 0.1 1358; A1 1359, 1365; E4 1360-1361; E11 1362; D2 1363-1364; F1 1366; E7 1367
- L1368-1372 Judgment calls in step 5ar (a secret said another way) → 0.7 1369; I1 1370-1371; I5 1372
- L1373-1376 Judgment calls in step 5ck (a secret in the picture of a page that moves by itself) → I3
- L1377-1385 Judgment calls in step 5gd (a key that a page writes in parts, and closed shadow roots) → 0.7 1378; I2 1379-1381; M1 1382-1383; I3 1384-1385
- L1386-1392 Judgment calls in step 5de (a secret in the picture of a page that moves, all that was left) → 0.7 1387; I3 1388-1392
- L1393-1403 Judgment calls in step 5al (a secret the page showed before a line kept it one) → I3 1394-1395, 1400, 1403; I1 1396-1397; I5 1398-1399, 1401-1402
- L1404-1415 Judgment calls in step 5l (secrets left in the files) → I1 1405-1407, 1409; 0.7 1408; I5 1410-1413, 1415; 0.6 1414
- L1416-1429 Judgment calls in step 5s (secrets typed plain, in pictures, and in an app's window) → I1 1417, 1419-1421, 1425-1426; 0.7 1418; I3 1422-1424; E6 1427; D5 1428; K3 1429
- L1430-1437 Judgment calls in step 5at (what a project may say of PlayBlocks' own words, tags and commands) → L3 1431-1435; G5 1436; H6 1437
- L1438-1450 Judgment calls in step 5e (a secret on a live session) → I5
- L1451-1466 Judgment calls in step 3w (secrets still in clear) → I4 1452-1454, 1466; I1 1455-1457; I5 1458-1459; I2 1460-1461, 1464; I3 1462-1463; B11 1465
- L1467-1477 Judgment calls in step 3o (secrets still in clear) → I2 1468-1469; I1 1470; I4 1471-1473; I3 1474-1476; I5 1477
- L1478-1489 Judgment calls in step 3t-2 (lines that did something else than they say) → A11 1479-1480; H6 1481, 1486; D2 1482-1483; H2 1484-1485; E7 1487; B3 1488-1489
- L1490-1496 Judgment calls in step 4c (a test for every template and word) → M2
- L1497-1507 Judgment calls in step 3h (secrets, a value read through a type, a named selector, `next`, a check on a step) → H6 1498; E7 1499-1500; B4 1501; A4 1502; I1 1503-1506; I5 1507
- L1508-1517 Judgment calls in step 3j (build labels, a `|` after a name, masking's menu, a file's own key) → M2 1509, 1515-1517; E7 1510, 1514; A12 1511; L3 1512-1513
- L1518-1530 Judgment calls in step 3l (a word nothing gives a meaning) → G5 1519-1524; F3 1525; A8 1526; A6 1527-1528; E8 1529; G1 1530
- L1531-1537 Judgment calls in step 3m (wrong answers that need no design) → B11 1532; J5 1533; A12 1534; G7 1535-1537
- L1538-1545 Judgment calls in step 5x (values that could be two, times that are waited) → A4 1539-1540; A2 1541-1542, 1544; A3 1543; K3 1545
- L1546-1563 Judgment calls in step 6a.1 (one way to read a value) → A2 1547, 1549; A4 1548, 1550-1555, 1557, 1561-1563; A3 1556, 1558-1560
- L1564-1583 Judgment calls in step 3z (what is none of a type, amounts in a locale, the time functions) → A4 1565-1568, 1570-1571, 1581; A2 1569, 1572-1575, 1579; A3 1576-1578, 1580; M2 1582; G2 1583
- L1584-1589 Judgment calls in step 3g (what the evaluator reads: references, truth, a field's error) → 0.1 1585; E7 1586; M2 1587; A4 1588; A9 1589
- L1590-1598 Judgment calls in step 6c's design (`docs/review/2026-12-21-6c-design.md`, section 9) → G10 1591-1596, 1598; 0.4 1597
- L1599-1613 Judgment calls in step 4a (the flip book, `src/views`; naming an element, `src/steps/naming.ts`) → J6 1600-1604, 1611-1613; H5 1605; B12 1606-1610
- L1614-1625 Judgment calls in step 4b (Entries and business entities) → J6
- L1626-1637 Judgment calls in phase 7's design (step 1e, `docs/review/2026-12-21-phase-7-design.md`, section 9) → M1 1627; J6 1628, 1631, 1637; H5 1629; B12 1630; K1 1632-1633, 1635-1636; J4 1634
- L1638-1645 Judgment calls in step 3a (colour roles for the word kinds, and masking a value) → L4 1639-1640, 1643-1645; I1 1641; L3 1642
- L1646-1654 Judgment calls in step 2f (wrapped links, and a secret as it is typed) → C2 1647-1648; I2 1649-1651; I5 1652; J5 1653; 0.7 1654
- L1655-1667 Judgment calls in step 2e (what wave 1 found) → M1 1656-1659; K3 1660; H6 1661; G9 1662; J1 1663; G5 1664; A12 1665; M2 1666; L4 1667
- L1668-1676 Judgment calls in step 2a (the build labels everywhere) → M2
- L1677-1684 Judgment calls in step 1b (flows, the demo and the Workbench) → E9 1678; 0.6 1679; J1 1680; M2 1681-1682; M1 1683-1684
- L1685-1691 Judgment calls in step 1a (the grammar's bugs and calls) → A11 1686; G5 1687; E3 1688; A12 1689-1690; M1 1691
- L1692-1702 Judgment calls in the phase 6b build, step 4 (a page's finding from the frame) → D7 1693-1694; J3 1695; M1 1696, 1699, 1702; B4 1697; D6 1698; E11 1700; J5 1701
- L1703 Judgment calls in the phase 6a build (the plan keeps the grammar's names) → M1
- L1704 Judgment calls in the phase 6a build, step 2 (comparing words and adverbs in the plan) → A5
- L1705 Judgment calls in the phase 6a build, step 3 (the runner's lists and patterns as questions to the word) → M1
- L1706 Judgment calls in the phase 6b build, step 1 (the surface, its two adapters and the driver's gestures) → M1
- L1707 Judgment calls in the phase 6b build, step 2 (the doers by family) → M1
- L1708 Judgment calls in the phase 6b build, step 2 (the families that do not read the app) → M1
- L1709 Judgment calls in the phase 6c build, step 3 (the old writers deleted) → A12
- L1710 Judgment calls in the phase 6c build, step 2 (the one writer) → A12
- L1711 Judgment calls in the phase 6c build, step 1 (the plan keeps its reading) → M1
- L1712 Judgment calls in the phase 6b build, step 5 (a bare reference's need asked when it resolves) → E3
- L1713 Judgment calls in the phase 6b build, step 4 (the checks and the outcome verbs as doers) → A6
- L1714 Judgment calls in the phase 6b build, step 3 (one loop for both adapters) → K3
- L1715 Judgment calls in the phase 6 design (phase 6's design page, in Git) → M1
- L1716-1725 Judgment calls in the phase 3e build (small copies) → M1 1717, 1720; G5 1718-1719, 1721-1725
- L1726-1733 Judgment calls in the phase 3b build (one reader of a thing) → G3 1727; M1 1728-1730, 1733; B4 1731; A11 1732
- L1734-1749 Judgment calls in the phase 1 build (every word says its facts once) → A10 1735-1743, 1747-1749; C3 1744-1746
- L1750-1756 Judgment calls in the phase 3a build (2026-12-19) → M1
- L1757-1766 Judgment calls in the phase 3d build (2026-12-19) → M1
- L1767-1774 Judgment calls in the phase 3c build (2026-12-19) → M1 1768, 1772-1774; E7 1769-1771
- L1775-1785 Judgment calls in the one stored tree build (roadmap phase 5a) → J3 1776-1780, 1782-1785; J1 1781
- L1786-1797 Judgment calls in the frames-as-changes build (roadmap phase 5c) → J3
- L1798-1802 Judgment calls in the one "same element" and one "how alike" build (roadmap phase 5b) → J3
- L1803-1811 Judgment calls in the one pixel source build (roadmap phase 4a, 2026-12-19) → J3
- L1812-1822 Judgment calls in the phase 0 build (2026-12-18, Dan's go at 19:00) → M2 1813-1814, 1818, 1820; L3 1815-1817, 1819; M1 1821; G9 1822
- L1823 Judgment calls in the late 2026-12-18 build → A2
- L1824 Judgment calls in the sentence forms (roadmap phase 8, call 19 as the roadmap recommends) → M2
- L1825 Judgment calls in the operation lists (roadmap phase 8, its first part) → K2
- L1826 Judgment calls in the tools page (roadmap phase 8) → K2
- L1827 Judgment calls in the settings table (roadmap 2a, held call 68) → G9
- L1828 Judgment calls in the kinds of the registry (roadmap 2b, held call 69) → G10
- L1829 Judgment calls in the 2026-12-18 build → E11
- L1830 Judgment calls in the identity build (2026-12-17) → E11
- L1831 Judgment calls in the `where` build (2026-12-17) → G5
- L1832 Judgment calls in the adverb build (2026-12-17) → A5
- L1833 Judgment calls in the definitions-as-blocks round (2026-12-17, from the definitions research, in Git) → G10
- L1834 Judgment calls in the gaps round (2026-12-16) → G7
- L1835 Judgment calls in the Workbench's own lists (roadmap 2d, calls 21 and 22 as the roadmap recommends) → M1
- L1836 Judgment calls in the table of structures (roadmap 2c) → M1
- L1837 Judgment calls in the guide's grammar chapter (roadmap phase 8, call 20 as the roadmap recommends) → K2
- L1838 Judgment calls in the examples gallery (roadmap phase 8, as the open-gaps research fits it) → L3
- L1839 Judgment calls in the open-gaps build (2026-12-17) → L3
- L1840 Judgment calls in the gaps build (2026-12-17, later) → L3
- L1841 Judgment calls on the features listed as having no wording (2026-12-16) → A11
- L1842 Judgment calls in the library round (2026-12-16) → A2
- L1843-1854 Judgment calls in the change feed build → M1
- L1856-1865 Judgment calls in the level build (roadmap phase 4c) → D7
- L1867-1871 Judgment calls in the canvas text build (roadmap phase 4d) → D7
- L1873-1874 (lines right under the section) → M1
- L1875-1884 The run timeline (`docs/plan.md`, frame reads and the run timeline, step 1), judgment calls for review → J1
- L1885-1901 The bell and what a failure keeps (`docs/plan.md`, step 1c; the numbers: `docs/review/2026-12-21-bell-and-onfailure-costs.md`), judgment calls for … → J1
- L1902-1910 Judgment calls in step 5ak (where the steps are goes with the steps) → H3 1903-1906, 1909-1910; H2 1907-1908
- L1911-1916 Judgment calls in step 5bh (whose what appears is) → J4
- L1917-1927 Judgment calls in step 5ec (a number in a context, and grids the rules do not know) → 0.2 1918; B3 1919-1924; B6 1925-1926; H3 1927
- L1928-1936 Judgment calls in step 5ch (a head that holds more than its titles, a number of things not there yet, a plural alone, a failure on no page) → 0.2 1929; B3 1930; B6 1931-1933; J2 1934-1936
- L1937-1949 Judgment calls in step 5bm (a failure on no page, several things of one phrase, titles in a table of their own) → B3 1938-1939; H2 1940; J4 1941; B6 1942-1944; J2 1945-1949
- L1950-1956 Judgment calls in step 5ga (secrets in an app's pictures, and a time limit's stop) → I3 1951-1954, 1956; H6 1955
- L1957-1964 Judgment calls in step 5dr (what a run keeps beside a line in an app, as its pass left it) → I3 1958-1959; H2 1960-1962; J2 1963-1964
- L1965-1971 Judgment calls in step 5bz (what a run keeps beside a phrase in an app) → H5 1966, 1969-1971; H2 1967-1968
- L1972-1978 Judgment calls in step 5ba (lines side by side inside a step, and a place that has closed) → H3
- L1979-1989 Judgment calls in step 5y (a line in another browser, tab or app, and a trigger there) → H2
- L1990-1996 Judgment calls in step 5ay (both sides of a check, and what follows a browser) → H2
- L1997-2005 Judgment calls in step 5z (what a line in another browser, tab or app takes with it) → H2
- L2006-2013 Judgment calls in step 5k (a line runs where it leads) → H2
- L2015-2021 Judgment calls in step 5t (a definition's own lines, and a line that is asked) → E9
- L2023-2030 Judgment calls in step 5m (the rest of what pass 5c found), on lines → H6 2025-2026; A9 2027; B11 2028; H2 2029; F3 2030

**Waits on Dan: judgment calls to go over** › **A failed run, as an agent reaches it**

- L2034 Judgment call in step 5cg → J5
- L2035 Judgment call in step 5bo → J2
- L2036-2041 Judgment calls in step 5x (when the page of a failure is read, and what a search tells) → J2
- L2042-2045 Judgment calls in step 5t (the page a failed test keeps) → J2
- L2047-2056 Judgment calls in step 3d → K2 2049-2051; J2 2052, 2056; F5 2053-2055
- L2058-2069 Judgment calls in step 5h (what a failed run keeps) → J2 2060-2065; F5 2066-2067; K2 2068-2069
- L2071-2081 Judgment calls in step 5o (a test's page let go, and the log's steps) → M1 2073; J2 2074-2081
- L2083-2092 Judgment calls in step 5ad (what a test leaves for its end) → H6
- L2094-2103 Judgment calls in step 5as (what a test leaves running) → H6

**Waits on Dan: judgment calls to go over** › **The page as text: the outline, its changes and the glance**

- L2107-2115 Judgment calls in step 5ar (names cut and guessed, the signs a page warns with) → F5 2109-2112, 2114-2115; K4 2113
- L2117-2141 (no heading of its own: the outline and the glance) → K1
- L2143-2149 Judgment calls in step 5m → K1

**Waits on Dan: judgment calls to go over** › **How a page is read**

- L2153-2160 Judgment calls in step 5hd (grids whose head, stuck columns or rows are drawn another way) → B6
- L2162-2168 Judgment calls in step 5dx (a head and the table under it, a title cut off at an edge) → B6
- L2170-2178 Judgment calls in step 5gj (long values in the past, on a stored page and to an agent) → H5 2172; K4 2173-2177; F4 2178
- L2180-2190 Judgment calls in step 5ed (what stands past the first letters of a long value, asked another way) → K4 2182, 2184-2190; H5 2183
- L2192-2204 Judgment calls in step 5bp (drop-downs that are typed in, small points of other libraries' lists) → D3 2194-2202; B6 2203; D1 2204
- L2206-2212 Judgment calls in step 5cm (words cut short as a window or a page is read) → K4 2208-2209; H5 2210-2212
- L2214-2223 Judgment calls in step 5bb (words in no colour, a label of a box, a drop-down with nothing chosen, a date field that goes) → C1 2216-2218; D2 2219; B1 2220-2221; D3 2222; B10 2223
- L2225-2234 Judgment calls in step 5cu (what calls a thing is what a person reads of it) → B1 2227-2231; C1 2232; D3 2233-2234
- L2236-2247 Judgment calls in step 5ag (a check of the past is asked of the page as it stood) → F4 2238-2242, 2244-2247; 0.1 2243
- L2249-2257 Judgment calls in step 5bc (checks of the past, as pass 5av found them) → F4
- L2259-2266 Judgment calls in step 5w (a check of the past looks in frames) → F4
- L2268-2276 Judgment calls in step 3v → M1 2270-2275; J3 2276
- L2278-2287 Judgment calls in step 5d (built-in profiles by what a page shows, and what a name keeps) → B8 2280-2285; E1 2286-2287
- L2289-2298 Judgment calls in step 5r (drop-downs a page draws, a platform's markup, a page a call is given) → D3 2291-2294; B8 2295-2297; H4 2298
- L2300-2308 Judgment calls in step 5f → C2 2302-2307; B1 2308
- L2310-2320 Judgment calls in step 5x (cards that turn, a button partly covered, the flip book) → C2 2312; D1 2313-2314; D2 2315-2317; B11 2318; B1 2319; J6 2320
- L2322-2332 Judgment calls in step 5ah (what an element's own style draws) → C2 2324-2327; C1 2328, 2330-2332; 0.1 2329
- L2334-2349 Judgment calls in step 5au (a control under its drawing, words a style draws, a time after a value) → C2 2336-2338; B10 2339, 2341-2345; 0.3 2340; F4 2346-2349
- L2351-2359 Judgment calls in step 5p → C2
- L2361-2364 Judgment calls in step 5ar (a switch, a menu's box) → B1
- L2366-2374 Judgment calls in step 5m → C2 2368-2371, 2373; B11 2372; B1 2374
- L2376-2385 Judgment calls in step 5v (which field words near it name) → B1
- L2387-2396 Judgment calls in steps 5aa and 5aj (a date the page writes back) → D2
- L2398-2404 Judgment calls in step 5ao (the column a cell is of, and a thing longer than what is free) → B6 2400-2403; D1 2404
- L2406-2413 Judgment calls in step 5ao (whose a page's rows are, and what a failure outside the plain case keeps) → J2 2408-2409, 2413; H6 2410; H2 2411; J1 2412
- L2415-2428 Judgment calls in step 5af (what a control is called by the words near it, PrimeReact's drop-downs) → B1
- L2430-2446 Judgment calls in step 5ap (drop-downs of other libraries, two of one type, a named profile's types, titles in a table of their own) → D3 2432-2439; M1 2440; G3 2441-2442; G2 2443; B6 2444; B1 2445-2446

**Waits on Dan: judgment calls to go over** › **What a step costs**

- L2450-2464 Judgment calls in step 3e → K5

**Waits on Dan: judgment calls to go over** › **What an agent pays for a whole task**

- L2468-2484 Judgment calls in building `scripts/agent-tasks.ts` → K5

**Waits on Dan: judgment calls to go over** › **How the chats work together**

- L2488-2494 Judgment calls in the board's claims and names → M3
- L2496-2501 Judgment calls in what `npm run check` says of a conflict mark left in a file (step 5hg, rule 7 of `scripts/check-leftovers.ts`) → M2

**Waits on Dan: judgment calls to go over** › **The Workbench's look and layout**

- L2507 A judgment call in step 6b-4 → L4
- L2508 A judgment call in step 1b → L4
- L2509 A judgment call in step 1b → L4
- L2510 (lines right under the section) → L4
- L2511 Judgment calls in the step blocks (2026-12-15) → L4
- L2512 Judgment calls in the look of the steps (2026-12-15) → L4
- L2513 Judgment calls in the panels round (2026-12-16) → L4
- L2514 Judgment calls in the profile editor round (2026-12-16) → L4
- L2515 Judgment calls in the tabs round (2026-12-16) → L4
- L2516 Judgment calls in the Blocks tab round (2026-12-16 night) → L4
- L2517 Judgment calls in the Workbench evening round (2026-12-16) → L4
- L2518 Judgment calls in the Workbench refined round (2026-12-16) → L4

**Held by Dan, 2026-12-18**

- L2522 (lines right under the section) → 0.8

**Locked, to build**

- L2528-2545 (lines right under the section) → O4

**Bugs**

- L2549-2774 (lines right under the section) → N2 2549, 2552, 2556, 2559, 2565-2566, 2572, 2578-2579, 2584, 2592-2593, 2621, 2648, 2747, 2752-2754, 2774; N1 2550, 2560, 2571, 2638, 2660, 2746, 2751; N4 2551, 2580-2583, 2620, 2749-2750, 2755; A5 2555; N5 2558, 2573, 2668, 2748, 2757; N3 2622, 2630; 0.4 2639; D1 2667; N6 2682-2683, 2693, 2699; 0.8 2756
- L2562-2563 Found by step 3t-1 → N2
- L2567-2570 Left by step 5bm, small points of pass 5be, all older than it → N2
- L2574-2577 Left by step 5eg → N2 2575; N1 2576-2577
- L2585-2588 Left by step 5gu, small, each older than it → N2
- L2589-2591 Left by step 6c-15, small → N1 2590; N2 2591
- L2594-2597 Left by step 6c-12, small → N1 2595-2596; N2 2597
- L2598-2610 Left by step 6b-12, each older than it, small leftovers for Dan's later review → 0.4 2599; N2 2600-2604, 2606, 2608-2609; N1 2605, 2607; N5 2610
- L2611-2619 Left by step 5dz, small points of the pass of 5cx, all older than it → N2
- L2623-2629 Left by step 5gd, each rare, small leftovers for Dan's later review, the first four a secret in clear in a picture → N3 2624-2627, 2629; N5 2628
- L2631-2637 Left by step 5gz, each rare → N2 2632-2635, 2637; N1 2636
- L2640-2644 Left by step 5er, rows with no markup and names, each rare → N2 2641, 2644; N1 2642-2643
- L2645-2647 Left by step 6b-15, both older than it, small leftovers for Dan's later review → N2 2646; N1 2647
- L2649-2653 Left by step 5gn, each older than it → N2
- L2654-2659 Left by step 5gs, small points of the pass of 5dn, all older than it → N2 2655, 2657-2659; N1 2656
- L2661-2666 Left by step 5gx and the pass of 5dv, each rare or small → N2 2662-2663, 2665; N1 2664, 2666
- L2669-2672 Left by step 5go, each older than it, small leftovers for Dan's later review → N2
- L2673-2675 Left by step 6b-3b, for Dan's later review → N3 2674; N2 2675
- L2676-2681 Left by step 6c-13, all older than it, small leftovers for Dan's later review → N2
- L2684-2685 Left by step 5hf, a small leftover for Dan's later review → N1
- L2686-2690 Left by step 6c-14, small leftovers for Dan's later review → N2
- L2691-2692 Left by step 6d-10, a small leftover for Dan's later review → N2
- L2694-2698 Left by step 5hi, small leftovers for Dan's later review → N3 2695, 2697; N1 2696, 2698
- L2700-2704 Left by step 5hk, small leftovers for Dan's later review → N1 2701; H1 2702; N2 2703-2704
- L2705-2708 Left by step 5hj, small leftovers for Dan's later review → N2
- L2709-2717 Left by step 5es, small points of the pass of 5dj, all older than it → N2
- L2718-2724 Left by step 5cz, small points of the pass of 5bn → N2 2719, 2721-2722; N1 2720, 2724; N5 2723
- L2725-2728 Found by step 6b-14, older than it, small → N2
- L2729-2731 Left by step 6c-16, small, each older than it → N1 2730; N2 2731
- L2732-2734 Left by step 6b-9, from pass 5bu's small points → N2
- L2735-2739 Left by step 5hd, all older than it, small leftovers for Dan's later review → N2
- L2740-2745 Left by step 5ch, small points of pass 5by, all older than it → N2 2741-2744; N5 2745
- L2758-2762 Found by step 5t → N4 2759-2760; N3 2761; N2 2762
- L2763-2764 Found by step 5bk → 0.2
- L2765-2768 Found by step 5aw → N1 2766; N2 2767-2768
- L2769-2771 Found by step 6a.6 → N4 2770; N2 2771
- L2772-2773 Found by step 5ad → N2

**Second pass (a chat that did not build it)**

- L2778-2949 (lines right under the section) → O1 2778, 2781-2832, 2835-2854, 2862-2876, 2879-2883, 2887-2897, 2900-2904, 2907-2942, 2946-2949; 0.8 2779, 2944

**Waits on a Windows run (attended)**

- L2953-2973 (lines right under the section) → O2

**Tech debt**

- L2979-2989 (lines right under the section) → O3

## Check

A script gave each of the 2,514 items one place and only one: 91 in Category 0, 1436 in quick batches, 987 in the others; the 225 remaining bullets are headings. Four paragraphs under "Locked, to build" (L2526, L2534, L2538, L2543) introduce the lines of O4 and hold no call of their own. Many single lines of 2026-12-15 to 2026-12-19 (L1703 to L1842, L2511 to L2518) hold a dozen small calls or more in one paragraph; they are placed by their main subject.
