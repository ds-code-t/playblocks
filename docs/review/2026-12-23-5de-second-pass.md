# Step 5de: the second pass

Chat `pass-5fd-1223`, 2026-12-23. This chat built none of what it checks. It proves the line of step 5de (a secret in the picture of a page that moves) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page.

The tree under test is main at `1d27edbc9` on Linux with the installed Chrome (159), Node 22.24, two cores. The main cases of findings 1 to 5 and 7, and every case of letters written one by one, were run again at `79f7ebd58` (5dx to 5et in it) and stand. "Older" means that the tree before the step does the same; it was built and run beside it. Finding 1 alone is new with the step. Each put-back was made alone in a scratch copy, the mends together in another. Every page here draws its key in red and nothing else in red, so a picture is searched for red. Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the put-backs | hold: the nine files pass, and each of the 24 put-backs fails the file the line names, by the test that is about it. Of seven of my own, six are noticed by none (small points) |
| (2) what moves a key: 23 shapes in five places (the page, a frame, a frame of another site, an open and a closed shadow root), known first and kept secret late | **known first: in none of 748 pictures of steps and of the runner,** but one of the runner's in a closed root. Late: 1 of 920 outside a closed root (**finding 4**), and in a closed root 4 of the runner's (**2**) |
| (2) a key that shows for 30 ms at a time, 17 ways | hold where the change log tells of it. **Not where nothing is written (6)** |
| (2) keys written letter by letter | as the text of an element, from 5 to 250 ms a letter, by spans, drawn anew, with a cursor, in capitals: known first, none in a picture, `log.jsonl`, `record.json` or `watch.ndjson`. **Not clean: one kept secret late, with an element for each letter (1); in a closed root (2); in a field, in what a style writes, with other signs behind it, in groups (3)** |
| (2) the runner's own picture, and the small ones | clean outside a closed root but for 3 and 6; **the first small picture once a key is known is not (5)** |
| (3) what it costs | next to nothing: a click on a page that shows a known key takes 174 ms and not 158. No picture of 15 ordinary pages is covered whole where the key is known. **But a page where much moves is busy with PlayBlocks (7, older, another step's)** |

The line cannot be struck yet. **To fix first: 1, 2 and 3.** 1 was sent to the lead as it was found.

Mends of 1 to 5 were tried together, some 80 lines in six files, and the one line of 7 by itself. What they leave is told under each finding, and what passes with them at the end of the page.

## Findings, most important first

### 1. Urgent, new with the step: a key kept secret late shows but for its first three letters

```js
const s = document.createElement('span'); s.textContent = key[n++]; line.append(s);      // every 30 ms, then it stands still
```

A later line keeps the key secret. Each step's picture of the page then has a cover over `Kv7` and the other 17 letters of 20 beside it in clear, however long the key has stood there whole. So in every such test here; the tree before the step covers all of it. The same where a style draws the letters in capitals.

In Playwright's own picture it is so where the key stands in several fields with a part in each, and a text beside them was written letter by letter: the first field is covered and the others are not.

The cause: once the page is seen to write a key letter by letter, `screenMasks` in `src/template/resolve.ts` gives its first three letters in place of the whole ("a text with a longer beginning, or the whole, holds the shortest one masked"). That is true of a text in one element, whose whole box is covered. Of a text in pieces only the pieces with those three letters are found, and `fieldsTogether` finds nothing by three letters. While the test runs the masks in force are asked beside it (`maskedStretches` with no `only`), so a key known first is covered.

Tried, 6 lines: it gives the whole and each longer beginning beside the shortest. None is left then. One line of `typed.test.ts`, which names the list, changes with it.

### 2. Urgent, older: a closed shadow root keeps no secret that is written letter by letter, nor one in the runner's picture

**Letters.** Of a key that the test knows from its first line, in the text of an element in a closed root:

| A letter each | Pictures that show 3 to 17 letters of 20 | In `log.jsonl`, `record.json`, `own.json` and the kept pages |
| --- | --- | --- |
| 5 to 60 ms | 29 of 47 | 14 to 18 letters |
| 120 ms | 10 of 11 | 11 |

By every other way of writing it (spans, a cursor, drawn anew, there and back) the same. The step follows what the observer's log tells, and no log has a closed root. In the log it stands all the same, in the rows of what appeared (`appeared: generic "g6atyped60c-Kv"`): such a root is read, and nobody follows what it says.

**Playwright's own picture** (`use: { screenshot }`), of a panel in a closed root that slides in, or a list sorted anew: 11 of 30 tests have the key in it, whole in ten: 2 of 15 known first and 9 of 15 kept secret by the last line. `changedSince` says that nothing changed, as nobody counts there.

Tried, two parts:

- **The observer takes up a closed root.** DevTools gives a node of one to the observer already, to look where it stands (`trail` in `src/watch/observer.ts`); from it `getRootNode()` gives the root, which is watched from then on as an open one is. 10 lines. My recommendation, for a step of its own: do so at the first read that lists a closed root, and not only once a key shows in it. Then the count is exact there too, what turns in it is told, and the special cases for closed roots (`same.exact`, `counted`) can go.
- **Playwright's picture of a page with a closed root is covered whole** where nobody looked at the key from its moment on. 5 lines, and 0 of 30 then. The price, for Dan's look: each such picture of a page with a closed root goes grey as soon as the test has any secret.

With both and the mend of 3, 25 pictures of 451 are left of 187 of 441, all but three of them of the ways that 3 leaves.

### 3. Urgent, older: a known key stands in clear while a page writes it another way than as the text of an element

The step finds that out by three beginnings in the same words of one element. Of a key known first, pictures of a step or of the runner that show more than two letters, in the page itself (in frames and an open root alike):

| How the page writes it, 40 ms a letter | Pictures | Most letters of 19 | In files |
| --- | --- | --- | --- |
| `input.value = key.slice(0, n)`, and in a `<textarea>` | 12 of 14 | 15 | the kept page, 18 |
| `content: attr(data-key)` | 6 of 7 | 14 | the kept page, 17 |
| with dots for the letters to come (`Kv7-ab••••••`) | 10 of 12 | all but one | all: record, log, watch, kept page |
| with random letters for those to come, as a "decoding" title has it | 9 of 10 | all but one | all |
| in groups of four (`Kv7a b12c`) | 8 of 12 | 17 | the kept page, all but the last group |
| from its end (`x`, `9x`, `Z9x`) | 10 of 13 | 16 | all |
| turned round in a ticker (`s.slice(1) + s[0]`) | 10 of 12 | all but one | all |
| in two goes, 14 letters and then the whole | 5 of 10 | 14 | all |

The causes: a value that a script sets is in no change log, and an attribute neither; dots and random letters are other words each time (`repeated` in `src/template/typed.ts` compares the words around); a group ends the count at its first space. The last row is the step's own first call (three beginnings, not two).

Tried, for pictures and the words of kept pages: a text that ends with three letters or more of how a known secret begins, whatever signs stand behind them, is covered as far as it has come (`begunAtEnd`, 20 lines, in `hiding`, `sought` and `useKeptWords`). It asks nobody to follow anything, so it holds from the first picture on, in a field, an attribute and a closed root alike. 42 pictures of 469 are left of 121 of 473, all but five of them of random letters or from its end. **In files most of it stays:** the same question belongs into `maskKnown`, for what the log, the watch and the kept page's values say.

The price, for Dan's look: a word of the page that ends as a secret begins is covered with its element (`Sun`, beside `Sunshine1`).

### 4. Older: what an accordion moves is told of nobody

```css
details::details-content { height: 0; transition: height .18s }  details[open]::details-content { height: 180px }
```

The key stands under the `<details>`, and a later line keeps it secret. 3 tests of 20 have one step's picture with the key whole beside its cover. With the clock set by hand, so that both looks find it at one place and the picture has it at the other, all 12 do, in the accordion and under it. Known first: none, by the step's own looks between two asks (12 of 12 before it).

The cause: Chrome 159 tells no animation of a `::details-content`, in `getAnimations()` or by an event, so `turning` says that nothing turns. The same holds for `::file-selector-button`, `::placeholder` and the parts of a `<progress>`; of these the first can push a key too (6 of 6 by hand). A thing that hangs on a moving one by CSS (`top: anchor(--a bottom)`) goes with it, and the stamp tells of the one alone (6 of 6 by hand).

Tried, 20 lines in `src/watch/observer.ts`: an accordion that was opened or shut may have moved anything for as long as its style says it takes. None is left of 16 tests, nor by hand. The file button and the anchor were not tried; both are rare.

### 5. Older: the first small picture once a key is known

The recording's small pictures are painted a moment after Chrome took them. The cover asks where the key stood since the picture, by what it saw before; at the first one it saw nothing before, and takes the place it finds for the place in the picture.

Called by hand, of 24 pictures each: a style that takes the key down and back 16 in clear, one round four corners 4, a script 21, one that shows it now and then 10; of the second picture none. In a test that keeps the key secret in its last line and then fails, 2 of 18 have one such picture (160 pixels wide: a large key can be read, a small one cannot).

Tried, one condition in `maskCover`: a picture older than the first look at the page is covered whole. 0 of 24 then, five times. It costs one small picture a test.

### 6. Older, rare: a key that comes and goes with nothing written

A key that stands in the page and is shown for 30 ms, five times a second, by a style sheet switched on and off, by a rule that a script changes (`sheet.cssRules[0].style`), or by a field's value: 6 of 212 pictures with the key known first, all of them in a frame or an open root, and 16 of 328 with it late. The 14 other ways (`hidden`, a class, a style, a text, an animation, a scroll, a frame put in and taken out, a cover moved away) leave none outside a closed root.

None of the three is a change of the document, so no log says that the key came. Chrome's own count of layouts moves (`FeedStamp.any`). Not tried. My recommendation: where that count moved between two looks at a picture, nothing was written, and the page holds the key where it does not show, the picture is taken again.

### 7. Older, step 5ag's: a page where much moves is busy with PlayBlocks

Found while a stamp of 5,000 rows was measured: every second one took one to two seconds. The time a page spends at work, with nothing done to it:

| The page | By itself | Watched, as in any test | With the mend |
| --- | --- | --- | --- |
| 20 rows that fade in and out (a skeleton) | 0% | 4% | 3% |
| 100 rows | 0% | **28%** | 9% |
| 300 rows | 0% | **74%** | 17% |
| 1,000 rows, 100 of them moving | 0% | **62%** | 9% |
| 5,000 rows, 280 of them moving | 0% | **95%** | 24% |

The cause: `moves` in `src/watch/stood.ts`, twenty times a second, asks each of up to 100 elements that moved for its animations (`el.getAnimations().length`), and Chrome looks through all of the page's for each.

Tried, one line: it asks the list it has just taken (`new Set(all.map((a) => a.effect?.target))`). My recommendation is to take it with the next step that touches the file: it slows every test on such a page.

### 8. Small points

- **What no guard notices,** each put back alone over `maskshot`, `secretpictures` and `shownsecret` (and `turning` or `cover.test.ts` where it belongs there): the moment of a small picture (`p.at - COMING` in `keptSmall`), a picture older than the first of the frames looked at (`before` in `maskCover`), a page younger than the runner's picture (`openedSince`), the stamp asked again after a read of what turns, a scroll that counts as a change (`changedAt` in `scrolled`), and the place a thing stood at as the time asked about begins (`trails`). The seventh, `looked?.at` in `paintedAs`, fails `secretpictures.e2e.ts`.
- **The step's second call says 5 ms more for a picture** of a page that shows a known key. A picture alone costs nothing more (33 ms both), a click in a test 16 ms more.
- **A key that a drawing shows somewhere else** (`<use href="#t" y="150">`, a `<symbol>`, a `<pattern>`) or that a style mirrors (`-webkit-box-reflect`) stands in clear in every picture, standing still and known first (older). The cover goes where the text is written.
- **A key that a page shows in groups of four, kept secret by the test's last line,** stands whole in Playwright's own picture (older): the page is not read again after that line, so nobody has told that way of writing it. The steps' pictures cover it.
- **A view transition with a slow callback** (160 ms, over and over) makes a click wait up to three seconds, on both trees: Chrome shows no new frame meanwhile. No picture of it shows the key.

## The cost

Known first and late, 14 clicks on each of 15 ordinary pages: a spinner, a skeleton, a ticker, a marquee, an SVG that turns, a clock, a number that changes twenty times a second, two progress bars, three dots, words that fade, a toast, a carousel, a view transition of another part.

- **Known: none of 175 pictures is covered whole,** before the step and after it.
- **Late, covered whole:** the number 14 of 14 on both trees, the dots 11 of 14 (14 before the step), a bar that a script moves on 5 of 11 (2 of 12), every other page 0 to 3 of 14 on both.

| | Before the step | Now |
| --- | --- | --- |
| a picture with no key, with one, with one beside a spinner | 17, 34, 33 ms | 17, 33, 35 ms |
| a picture with a key in 400 rows | 65 | 66 |
| a click in a test: no key, a known one that does not show, one that shows | 141, 142, 158 | 141, 142, 174 |
| a stamp of 5,000 rows: none turn, 100, 280 (finding 7's time left out) | 1.7, 6.3, 26 | 2.0, 6.5, 29 |
| the same, a sheet added and an animation begun before each, 6,200 rules | 320 | 292 |

## What was run

- (1) Each guard alone. The 24 put-backs of the line, the eight that need the built package each on a build of its own. Seven of this chat's own.
- (2) 630 tests on `1d27edbc9`, which left 5,702 pictures: 24 shapes that move a key (view transitions of a part, of a named part, with a slow callback and with the key taken out; accordions three ways; a dialog, a popover and a drawer that slide in; bursts of 20 ms four ways; tickers four ways; four corners; a zoomed part; a list sorted anew; a smooth scroll), 22 that write it letter by letter and 17 that show it for 30 ms, each in five places, known first and late, 8 to 10 clicks, `use: { screenshot: 'on' }`. The 220 of letters again at `79f7ebd58` (2,417 pictures), each key with a beginning of its own: where all begin alike, the masks of one test hide what another leaves in its files, on trees before step 5et.
- (2) 16 pages moved by a style alone, the clock set by hand, on both trees.
- (2) The finds repeated: 16 tests of accordions, 18 that fail, 30 with a closed root.
- (3) 15 ordinary pages, seven pictures and ten stamps, 45 clicks and checks on seven pages; each on both trees.
- With the mends of 1 to 5: the type check and the unit tests of `template`, `watch`, `driver-browser` and `steps` pass but for the line in `typed.test.ts` that finding 1 names, and so do the five browser guards of the step and `src/steps/keptframes.e2e.ts`.
- Left out: Chrome's full-size pictures (`dense`), a live session, and a key drawn on a canvas, which no cover knows.
