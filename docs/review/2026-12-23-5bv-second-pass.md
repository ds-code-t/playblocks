# Step 5bv: the second pass

Chat `pass-5cy-1223`, 2026-12-23. This chat built none of what it checks. It proves the line of step 5bv (checks and gestures that passed wrongly) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `64c48e20`, on Linux with the installed Chrome (159), Node 22.24, two cores. Findings 1 to 8 were run again at `51dbe81e` (steps 5cf, 6d-5 and 6c-7 in it) and stand. "New" means that step 5bv brought it, "older" that the commit in front of it (`b935ec0e^`) does the same. Each put-back and each mend was made in a scratch copy. The pages are this chat's own. Nothing ran on Windows, and no gesture was run in an app.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the put-backs | hold: the guards pass, and each put-back the line names fails its file, 28 in all. Of 27 more of this chat's own, 14 go unnoticed (finding 9) |
| (2) claims in the past, both ways | hold: 1,989 random lines, each asked `was` and `was not`, against a true read of the page at each of its five moments. Never do both hold, and the answer is the page's, but for a section with nothing left in it, which the past has as shown and empty (the step's call: no place is asked). **What stops: a moment that cannot be compared (finding 5). What was never in sight counts once it is gone (finding 6).** On a session the past is refused, as before |
| (3) lines joined by arrows, at random | hold: of 110 lines, 109 do the same in a test and on a session, and what the line reads as; so do some 20 written ones with a second browser, names and several things. **Not clean where a Dialog follows (findings 3 and 4)** |
| (4) lists with one that is not there | hold: of 8,164 lines, some 3,340 read, each held against ten pages where the missing one is there and says something else. None holds that would not hold on all ten (small points: some are too strict, and how-many words stop) |
| (5) real pages, against the picture | the tooltips of hint.css, balloon.css, microtip, cooltipz, Primer, Spectre and Fomantic, badges, stars and replaced pictures are right, light and dark, at rest and under the mouse. **Not clean: words on a see-through ground (finding 1), words drawn in place of an element's own (finding 8)** |
| (6) forms of six libraries | Bootstrap holds, and so does Material UI. **Ant Design, PrimeReact, Element Plus and Vuetify: what a drop-down shows is two Texts (finding 7). The prompt of a password is none (finding 2)** |

The step did most of what it set out to do: on 150 random pictures of drawn words, 8 are found that the picture does not show where 65 were, and on four libraries' forms 100 answers in 744 are not what was asked for where 392 were.

**Findings 1 to 3 are urgent:** a check or a line passes over something wrong. All three are new, and were sent to the lead as they were found. 4 to 8 are older. The line can be struck once 1 to 8 have a step. Mends of 1 to 3 (in part), 5 and 6 were tried together; what passes with them is at the end.

## Findings, most important first

### 1. Urgent: words drawn on a see-through ground are not there (new; of an element's own, older)

```html
<style>.sale::after { content: "Sold out"; background: rgba(0, 0, 0, .5); color: #fff; … }</style>
```

White on grey, plain to read. On a white page:

| Line | Before the step | Now |
| --- | --- | --- |
| `ensure no Text contains "Sold out"` | fails | **holds** |
| `ensure the "Sold out" Text is not visible` | fails | **holds** |
| `ensure the "Sold out" Text is visible` | holds | fails, and says only that it may not be on the page |

It is so for every ground whose strength is .5 or less, dark on light and light on dark; at .51 all is right. Where an element says the words itself it is the same and older, with `no ink` as the reason: `Off` on Ant Design's switch, white on `rgba(0, 0, 0, .25)`.

The cause: `colourOf` in `src/driver-browser/domsnap.ts` takes a ground of .5 or weaker for none, so the words are held against what is under it, the page's white. `outOfSight` asks the same since this step.

Tried, some 25 lines there: `effectiveBg` and `groundUnder` lay each see-through ground over the one under it. All of these are right then.

### 2. Urgent: the prompt of an empty password box is no Text (new)

Over `<input type="password" placeholder="Your password">`, `ensure no Text contains "Your password"` holds and `ensure any Text contains "Your password"` fails; before the step it was the other way round. The prompt of any other field is a Text, now also inside its label. PrimeReact's `Password` is the case on a real form.

The cause: `wordsIn` in `src/snapshot/query.ts` asks `fieldWords` of `src/snapshot/shown.ts`, which gives nothing for a password. Its value is no words; its prompt, while it is empty, is.

Tried, one line in `fieldWords`: the prompt, where nothing is typed.

### 3. Urgent: an answer to a Dialog that never opened passes, and answers a later one (new after a gesture; older without an arrow)

`A` opens nothing. `Delete` asks `Delete all?`. In a test; on a session each of the first two is told, rightly.

| Line | Before the step | Now |
| --- | --- | --- |
| `click the "A" Button -> click the "A" Button, then accept the Dialog` | fails: `no dialog opened to accept` | **passes** |
| `click the "Delete" Button -> click the "A" Button, then accept the Dialog` | fails | **passes**, with the Dialog dismissed |
| after either, on a line of its own: `click the "Delete" Button` | the Dialog is dismissed | **the Dialog is accepted** |

Without an arrow the first is known (`docs/open-items.md`, "Found by step 5aw"). The third is what makes it weigh: an answer left over says yes to a question no line answers, in a test that passes.

The cause: `ahead` in `src/steps/run.ts` says that the phrase after is done as soon as the answer is ready, and nobody looks whether it was given. The mend is to look after the phrase: where `session.armed` is still set, wait as `dialogStep` does, then take it back and fail. Not tried.

### 4. With `try`, `verify` or `or`, a phrase done several times has its first Dialog answered (older; the step's call)

The call says that the last is answered. In a test:

| Line | What the page is told |
| --- | --- |
| `click the "Ask" Button 2 times, then accept the Dialog` | no, yes |
| the same after `verify` or `try`, or with `… or click the "A" Button` | **yes, no** |
| the same in a gesture: `click the "A" Button -> try click the "Ask" Button 2 times, then accept the Dialog` | **yes, no** |

And on a session the plain line stops at the first Dialog (`blocked`), since no browser dismisses it there; the second press never comes. The call leans on that dismissal.

The cause: the branches for `ifItFails` and `orElse` in `runPlan` (`src/steps/loop.ts`) make the answer ready before the phrase is taken apart. Tried: they hand that work on to the phrase inside. `try` and `verify` are right then; after an `or` whose first way fails, the answer made ready for it has to be taken back too. On a session the ones before the last need an answer of their own (dismiss).

### 5. A check of the past stops at a moment that cannot be compared (older)

A total says `Loading`, then `40`, then `Loading` again, within the time asked:

| Line | |
| --- | --- |
| `ensure the "Total" Section number was 40` | holds |
| `ensure the "Total" Section number was greater than 30` | **stops:** `"Loading" cannot be read as number` |
| `ensure the "Total" Section number was not greater than 50` | **stops** |

The same for a blank, for `N/A`, for an amount of money beside a plain number, and for `any Cell number`. A check of the past is mostly wanted of just such a page. The principle says that a check of several stops only for one that would decide it, and a set leaves out the members that cannot be compared (`keep` in `src/lexicon/evaluate.ts`).

Tried, some 15 lines in `heldSince` (`src/steps/tense.ts`) and `runTensedCheck` (`src/steps/run.ts`): such a moment is passed over, and the check stops only where no moment could be compared. That `was not` then holds over a moment that said `Loading` is a call to list.

### 6. An element's words that were never in sight count as seen once they are gone (older)

The step asks of the words a style draws whether that style puts them away. The same words in an element are asked nothing. While they are there the page now says that they are out of sight; as soon as they go, `was visible` holds:

- **a line for screen readers alone** (`visually-hidden`, `aria-live`), written for a moment and emptied: `ensure the "Item added" Text was visible in the last 1 minute` holds, and `ensure no "Item added" Text was visible` fails;
- `text-indent: -9999px`, `font-size: 0`, `left: -9999px`, `scale(0)`, and words drawn inside an element that is so.

A call of step 5ag says that one that has gone counts where the styles showed it. Here the styles say that it did not show.

Tried, some 20 lines in `src/watch/stood.ts`: `putAway` in two, what puts all of an element away (cut, squeezed, far off with its whole width) and what puts its words away (too small, indented). A row of slides moved far to the left stays seen. A page of 15,000 elements drawn anew takes 0.26 s in place of 0.19 s. What a box cuts off (`text-indent: 100%` with `overflow: hidden`) needs a place, and stays.

### 7. What a drawn drop-down shows is two Texts (older)

On PrimeReact, Element Plus and Vuetify for the chosen word, a chosen tag and the prompt, on Ant Design for a tag and the prompt: `click the Text containing "Large"` stops with `2 elements match`, and `ensure exactly 1 Text contains "Large"` fails. One is the element that says it, the other the field beside it that the library types into. Material UI has one element for both, and is right.

The cause: `wordsIn` in `src/snapshot/query.ts` gives the field what the list shows as chosen or as its prompt (`n.list`, and `n.value`, which is the same). Tried: leaving both out where the page draws the list. The prompts are right then, and Ant Design's tag; on PrimeReact and Element Plus something else gives the field its choice still.

Vuetify's outlined field has its label twice, one of them hidden, and a count finds both: that is step 5cx's (finding 2 of the pass of 5cb).

### 8. Words drawn in place of an element's own are not there (older)

The usual way to put other words on a button by a style alone:

```html
<style>.buy { font-size: 0 } .buy::after { content: "Add to bag"; font-size: 16px }</style><button class="buy">Buy</button>
```

A person sees a button that says `Add to bag`. `ensure no Text contains "Add to bag"` holds, and `the "Add to bag" Button` is not found. The same with `visibility: hidden` on the element and `visible` on what is drawn, and where the element's own words have the colour of the ground. With `color: transparent` or `text-indent: -9999px` it is right: there the words alone are marked as out of sight (`showsBeside`), and here the element is.

### 9. What the guards do not notice

Fourteen put-backs, eight with a line or a page that then goes wrong:

| Put back | The line or page |
| --- | --- |
| `eachStood`'s loop in `src/steps/run.ts` ends at the first that holds, joined by `and` too | `ensure no "Bo" Text and no "Ada" Text was visible`, where Ada was |
| `pastOf2` in `src/steps/bind.ts` drops the margin beside a value it compares itself | `ensure the "Units" Section was "13" within 2`, where it was 12 |
| `by` in `runPhraseCounted` is the first phrase of a gesture | `(await pb('click the "A" Button -> click the "B" Button')).element` is `the "A" Button` |
| `lookedBy` in `src/lexicon/evaluate.ts` says nothing | `ensure no Row that contains the "Nope" Cell text exists` holds with no warning |
| `outOfSight`: no cut by the box round it | `::after` at `left: 300px` in a box 200 wide that cuts |
| `outOfSight`: fixed beside the window | `::after` at `position: fixed; left: 3000px` |
| `outOfSight`: a box it is placed past cuts it | `::after`, placed by the box round one that cuts, shows, and nothing finds it |
| `wordsMoved`: no cut by its own box | `text-indent: 100%; white-space: nowrap; overflow: hidden` |

No line was found for the other six. The three that count how many of a list are not there (`kindResults`, `same` and `couple` in `src/lexicon/evaluate.ts`): with one that is not there taken for one that is not like it, the 556 lines asked again gave the same answers, since a claim that fails with something not there is a no either way. If no line needs them, they can go. And in a gesture the names its later phrases read (`runPhrase`), the time of a phrase of its own (`inItsTime`) and no stop between two (`stop`).

### 10. Small points

- **Too strict, never wrong:** `ensure the "A" Section text does not contain (the "B" Section text and the "X" Section text)`, with X not there, fails though B alone decides it. The call says "where the others leave it open".
- **A how-many word over a list with one that is not there stops,** `any of`, `at least 1 of` and `none of` alike (`no "X" Section was found`), and in an `if` it stops the test, where `or` and `and` give a yes or a no (older).
- **`{{units}}'s number was 12` is refused** (`a past check looks back at a described thing`), where `{{units}} was 12` is asked. The refusal could say to leave the part out.
- **A press right after a scroll in a gesture fails about once in a hundred** (`scroll down -> click the "D" Button`: `is still not visible after: scroll page dy=-600`, four times over; older). The read taken while the page scrolls seems to be kept for the page after it, as the first bug under "Bugs" has it for a letter typed.
- **On a session, `click the "Nope" Button or click it` finds no `it`,** and says so of `Nope`; in a test it presses (older).
- **`<input type="date" placeholder="…">`:** the prompt is a Text, and Chrome draws none (older).
- **The chosen option of a plain `select`** counts as one Text, and `the "Large" Text is visible` finds none (older).
- **A tooltip a style draws that lies under another one** counts as seen: what lies over drawn words is not asked.

## What was run

- (1) The three unit files (22 tests) and the eight browser files (18), on main and with each put-back alone. The copy's build is the same, byte for byte, as `npm run build` gives.
- (2) Thirty-nine things (sections, a button, a box, a field, a drop-down, items, cells, rows, counts, lists by `and`, `or`, `none of` and `no`, seven kept under a name) by some 230 claims: every comparing and order word, six adverbs, margins, `between`, sums, value types with and without a condition, patterns, states alone and joined, what a thing is, and values read off the page. Once with every section drawn anew at each change.
- (3) Phrases of clicks, double clicks, right clicks, keys, scrolls, hovers and waits, with how often, `or`, `try`, names, `it` and a place of their own. 24 lines with a Dialog, on a real session of the CLI too. A few lines of the first try were this chat's own fault (a name that stood behind a place names the place) and are not counted.
- (4) Nine comparing words and six order words, by thirteen ways to join two or three values, with `not`, and in filters.
- (5) Each word was made clear and the picture before held against the one after. Beside the libraries 370 random pictures of a drawn word: places, turns, cuts, sizes, colours. What is left there: boxes that scroll, words of an element's own that are not seen (finding 8), and a box that stands outside the one whose ground it is held against.
- (6) Each form light and dark, at rest and with its first field in focus, in a test and on a session.
- The mends together: 756 unit tests (`src/snapshot`, `src/lexicon`, `src/driver-browser`, `src/watch`, `src/steps`) pass, and on Chrome `past`, `pastanew`, `pastframes`, `drawnwords`, `ownlabel`, `joiners`, `order`, `inkless`, `otherlists`, `fieldkinds`, `runover`, `smallmessage`, `ownwords`, `drawnlist` and `wordsfirst` of `src/steps`. `ordinarypages` fails in four places, on main in the same four (steps 5cx and 5ch).
