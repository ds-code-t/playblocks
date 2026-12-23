# Step 5ck: the second pass

Chat `pass-5dd-1223`, 2026-12-23. This chat built none of what it checks. It proves the line of step 5ck (a secret in the picture of a page that a style or a script moves there and back) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `0bbcae30`, on Linux with the installed Chrome (159), Node 22.24, two cores. The main cases of findings 1 to 6 were run again at `6b28a31a` (steps 6d-5, 6c-7, 5bx, 5ch and 5cm in it) and stand. "Older" means that the tree before the step does the same; it was built and run beside it for 1, 2 and 5 and for the cost, and is told from the code for the rest. No finding is new with the step. Each put-back was made alone in a scratch copy; the mends were tried together in another. Every page here draws its key in red and nothing else in red, so a picture is searched for red. Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the put-backs | the five files pass, and each put-back fails its guard for its own reason. The one of the closed shadow root (`counted` in `capture.ts`) does so in three runs of four. Six more of this chat's own are noticed by none (finding 7) |
| (2) the shapes the step was built for: carousels, tickers, accordions, toasts, flipped cards, letters that a style brings one by one, a scroll-driven animation, a slider; known first and late, in the page, a frame, another site's frame and an open shadow root, on a busy machine too | hold in every picture a step or the recording takes |
| (2) a view transition | **not clean: the key stands whole in a quarter of the pictures and more (finding 1)** |
| (2) what a style moves, where the stamp does not see the key in it | **not clean: findings 2 and 3** |
| (2) letters that a script writes one by one | **not clean: finding 5** |
| (2) small pictures, Playwright's own | small ones as the steps' own; **Playwright's own not clean where a script moves the key (finding 6)** |
| (3) what it costs | nothing on most pages; a bar or dots that change their height or width in the flow lose more pictures from before the key is a secret ("The cost") |

The line cannot be struck yet. **To fix first: 1, 2 and 5, a key that the test knows from its first line and that stands in clear.** Mends of 1 to 4 were tried together, and leave none of theirs but one, named in finding 2.

## Findings, most important first

### 1. In a view transition the key stands where the document does not have it (older)

```js
document.startViewTransition(() => { box.style.marginTop = '220px'; });      // or box.innerHTML = ''
```

While it runs (a quarter of a second, longer where the page says so or waits in it), Chrome draws a picture of how the page looked and fades it into the new one. The document is at its new state from the start. So the cover goes where the key is by the document, or nowhere where it has gone, and the picture shows it at the old place.

| The key | Pictures that show it whole |
| --- | --- |
| known from the first line: moved, or taken away and put back | 23 of 60 (`6b28a31a`), 20 of 86 with a slow one among them |
| the same before the step | 13 of 85 |
| kept secret late | Playwright's own now and then, and 1 small one of the recording; the steps' are covered whole |

The cause: `turning` in `src/watch/observer.ts` gets these animations, asks what their pseudo-elements say (nothing) and leaves them out. One that waits for its callback has no animation yet at all.

Tried: while `document.activeViewTransition` is there, the stamp says that anything may have moved, on another leg at each moment. Then 0 of 59, and a picture is taken again until the transition is over, or covered whole.

### 2. Six ways a style moves a key that the stamp does not tell (older)

Each is a page whose style has the key jump there and back. With its clock set by hand, so that both looks find the key at one place and the picture has it at the other, each shows the key whole though the test knows it from its first line. Left to itself such a page does so seldom for a known key, and for one kept secret late in up to half the pictures:

| What moves it | Known, clock set by hand | Late, left to itself |
| --- | --- | --- |
| a keyframe that sets a property of the page's own (`--x`), which gives another element its height | shown | 4 of 15 |
| the same beside an ordinary property (`--x` and `opacity`) | shown | 3 of 10, in a shadow root |
| any, where a style writes the words in the moved part: `content: attr(data-key)` | shown | 6 of 13 |
| any, where the key stands in several fields of it (`Kv7` `fixed` `qZ9x`) | shown | 5 of 13 |
| any, where a style draws it in capitals (`text-transform`) and the page holds it in small letters | shown | 5 of 13 |
| the panel of a component with the key in its slot, as dialogs and tabs of web components are made | shown | none seen |

The causes, all in `turning`:

- `getKeyframes()` leaves out a property of the page's own, so `framesOf` finds no property and takes the element for one that moves alone.
- `drawnIn` reads texts, fields and three attributes. It reads no `::before` and `::after`, looks at each field by itself, takes a text as it is written and not as it is drawn, and does not follow a slot. The search for the boxes (`textShowing` in `src/driver-browser/domsnap.ts`) knows them all.

Tried, some 45 lines: an animation with no property told, or whose `@keyframes` rule names one with `--`, may move anything; `drawnIn` adds what the two pseudo-elements say, follows slots, says a text in capitals and small letters too where a style changes them, and gives nothing (so: may hold it) where two fields hold something. Then none of the six is left, but for the second in a shadow root: the rule has to be looked for in the sheets of the element's own root, and mine looked in the document's. A stamp of 280 things that turn takes 15 ms in place of 12.

### 3. A key that goes round corners stands beside the line that covers it (older; the step's third call)

Where three pictures in a row each go over a turn, the line through the two places the key was seen at is covered. That holds for a thing with two places. One with four (`0,0`, `300,0`, `300,200`, `0,200`) may be seen at two in one row and stand in the other row in the picture.

Left to itself, the recording of a failing test shows it: 1 of the 33 pictures of a test with the key known, 1 of 29 with it late, both small ones. A small picture has only two looks to go by.

Tried: `coverOver` in `src/driver-browser/shot.ts` covers the whole picture where something turned. The one test that then fails is the one that asks for the line (`cover.test.ts`). My recommendation is to take it: three pictures in a row over a turn are rare, and nothing tells the way between two places.

### 4. A kept page's picture of a frame shows a key that stands in pieces, with nothing moving (older)

A page has a frame, and in it the key in several elements (`<i>Kv7</i>-<i>fixed</i>`, or a letter in each) or in several fields. A later line keeps it secret. The step's pictures and the page's markup are clean, and the picture of the frame kept beside the markup (`assets/<name>.png` in the record) has the key whole. So on each of three pages, with a frame of the page's own site and of another.

The cause: `keptFrame` in `src/steps/frames.ts` looks for the key in the markup as one text.

Tried: it asks the words as a person reads them on (`saidOn`) and the fields together (`fieldsTogether`) as well, two lines. Then all six are covered.

### 5. A known key that the page writes letter by letter stands there but for its last letter (older)

```js
setInterval(() => { p.textContent = key.slice(0, ++n); }, 30);
```

Whole, it is masked everywhere. Until then it stands as far as it has come: `Kv7-typedpage-qZ9` of `Kv7-typedpage-qZ9x`.

- In 30 of 39 pictures of a page that does so over and over, with any part of it from one letter on, in a shadow root alike.
- In `log.jsonl`, `record.json` and `watch.ndjson`, with each number of letters.

The cause: how a secret begins is masked where the page repeats one that a step **typed** (`Followed` in `src/template/typed.ts`). One the test knows another way (`kept secret`) is not followed.

My recommendation: every known secret of six letters or more is followed, as a typed one is, from the first time the same words show it twice with more of its letters; and a picture is covered where a text ends with three letters of one or more, as it is while a secret is typed (`halfTyped`). Not tried.

### 6. Playwright's own picture, where a script moves the key (older)

`use: { screenshot }` takes its picture just before the cover is asked, and up to half a second may lie between them. What a style moves is thought of (`paintedAs` in `src/steps/maskshot.ts`). A script that sets a class or a place with a short transition, or starts an animation of a tenth of a second again and again, is not: once that is over nothing turns, and the change log tells of words alone. 3 of 24 such pictures show a known key, two of them whole.

My recommendation: the page's observer says when it last counted a change, and a picture younger than that is covered whole where the key shows at all. Not tried.

### 7. Small points

- **SVG's own animation** (`<animateTransform>`) is in no list of the page's animations, as a `<marquee>` is not: with its clock set by hand a known key is shown; left to itself 0 of 40 pictures with the key known, and late 3 of 9 in a shadow root.
- **What no guard notices,** each put back alone over all five files: the limit of 300 animations (`TURNING`), a scroll-driven animation taken for one that goes by the clock (`a.timeline === document.timeline`), Playwright's own picture beside something that turns (the last question of `paintedAs`), a JPEG (`now.turned` in `windowShot`), a picture of the whole page (`...how` in `covered`), and a read under the picture's own stamp in a closed shadow root (`same.exact` in `shownAt`).
- **The guard of the closed root** (`closed` in the third test of `shownsecret.e2e.ts`) is luck: with eight clicks it lets the put-back pass one time in four. A read whose `raw.shadow.closed` is told by hand would be sure.

## The cost

The key stands still beside something that moves; 30 pictures of each page with the key known, 15 in a test that keeps it secret at its end, twice.

| Page | Known: taken again | Late: covered whole | Late, before the step |
| --- | --- | --- | --- |
| nothing moves | 0 | 0 of 30 | 0 of 30 |
| a spinner, a skeleton, a ticker of news, a bar out of the flow | 0 | 1 to 2 of 15 | 1 to 4 of 15 |
| a clock of seconds | as before the step | 2 of 16 | 1 of 16 |
| a bar that a script moves on every half second, with a transition | 1 to 6 of 30 | 13 and 14 of 16 | 11 and 12 of 16 |
| a progress bar in the flow that grows over and over | 0 | **4 and 5 of 15** | 1 of 15 |
| three dots in the flow that change their height | 12 of 30, 17 ms each more | **12 and 13 of 15** | 1 and 2 of 15 |
| a circle of an SVG that grows | 2 of 30 | 15 of 15 | 14 of 15 |
| words or fields that fade in and out, a number that changes twenty times a second | 0 | 14 of 15 | 14 of 15 |

No picture is covered whole where the key is known. The bar and the dots are the step's second call at work: they change a width or a height, which might push the key. My recommendation, for a later step: what grows in a parent of a fixed size pushes nothing outside it.

A stamp of a page of 5,000 rows, in the middle of 60:

| So many of them turn | Now | Before the step |
| --- | --- | --- |
| none | 2.8 ms | 2.7 ms |
| 1, with no words | 3.7 | 3.6 |
| 100 | 6.1 | 5.0 |
| 280 | 11.6 | 6.0 |
| 400 | 13.5 | 7.1 |

## What was run

- (1) Each guard once whole, each alone. The seven put-backs of the line, the closed root's four times, and six of this chat's own.
- (2) Some 30 pages, each in the page, a frame, another site's frame and an open shadow root, with the key known first and kept secret late, 8 to 12 clicks each: some 230 tests, and every picture they left searched, those of the record, the kept pages and Playwright's own (`screenshot: 'on'`) among them. The same pages with no secret, to see that each does show its key. Fifteen of them with large letters and a failing end, for the small pictures of the recording. Thirteen with three other programs at work on the two cores.
- (2) 20 pages with the clock set by hand, on the tree before the step for six of them, and with the mends.
- (3) 13 ordinary pages, on three trees.
- The mends of 1 to 4 together: the guards of the step and `src/steps/keptframes.e2e.ts` pass, but for the line in `cover.test.ts` that finding 3 names.
- Left out: Chrome's full-size pictures of the screen (`dense`), which are covered whole by the step's own call, and Edge, Firefox and Safari.
