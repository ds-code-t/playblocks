# Step 3k: the second passes of steps 2f and 3a

Chat `pass-3k-1221`, 2026-12-21. This chat built none of what it checks. It proves the three lines under "Second pass" in `docs/open-items.md` that steps 2f and 3a left, by running the program as each line says (held call 57), and changes nothing but this page.

The tree under test is main at `a468d13` (the code of `193d216`, step 2f's last commit), on Linux with the installed Chrome, Node 22.24, two cores. The findings were run once more on the code of `96aa1fd`, with steps 3d and 3g in: they stand. Put-backs were made one at a time on a scratch copy. The pages and projects are this chat's own, made as `freshProject` makes one. Nothing ran on Windows.

## The answer in short

| Line under "Second pass" | Result |
| --- | --- |
| Step 2f, what stands beside something over two lines | Clean: the put-back fails both tests; on random pages nothing that plainly shows is marked covered, and nothing under a cover is missed |
| Step 2f, a secret as it is typed | Not clean: a page that answers a little late leaves the beginnings in the log and the record (finding 1); file names, the performance trace and the accessibility tree hold secrets too (findings 3 and 4). The put-backs the line names all fail the test |
| Step 3a, colour roles, and masking a value | The colours are clean, but for one guard (finding 6). Masking is not: a masked value stands in clear in the record when its step is not reached (finding 2), and the menu has two faults (finding 5) |

The first line can be struck; the other two cannot.

## Findings, most important first

### 1. A page that answers a moment late leaves how a secret begins in the log and the record

This is the bug step 2f set out to fix, on a page that asks a server at each key, as a suggestion list does. The secret is `ZQ7x-Vault9`; the page writes `found for …` with each answer.

| Answer comes after | What a passing run keeps |
| --- | --- |
| 5 ms | by the run: nothing (one of seven), the last few beginnings, or all of them |
| 40, 150, 350 and 600 ms | the beginnings up to `ZQ7x-Vault`, in `log.jsonl`, `record.json` and the project library |
| over 300 ms | the same, and in the watch's rows (the page's console) |
| the answer to an early key comes last (1.5 s) | in a failing run also the kept page, `screen.jsonl` and the whole `diagnosis` folder: `ZQ7x` is what the page still shows |

Eleven letters are typed in well under a tenth of a second, so on a real server nearly every answer comes after the last one. By then the observer notes again (`typing()` in `src/watch/observer.ts`): only an element that changed during the typing is held back (`late`), not one that an answer changes afterwards. The rows and events are read for beginnings for 300 ms more (`TAIL_MS` in `src/template/typed.ts`), the change log not at all. The e2e page answers at once or within a frame, so the test passes. Holding back every element's text that shows a beginning, for as long as the page's requests from the typing are open, would cover it.

What holds, in a passing and in a failing run, light and dense: a framework that draws from a queue 40 ms after each key, a field in a frame of the same site and of another, both told to the page outside; the console, errors thrown, lost promises, storage, cookies, headers, a beacon, the address's path and the title; a secret of 45 letters typed into a page that takes 60 ms a key.

### 2. A masked value whose turn never comes stands in clear in the record

A value is known as a secret only once it is resolved, and nothing resolves before it is needed (principle 23). So the sentence keeps it wherever the step stops first:

- `click the "Missing" Button, then enter {{$mask("Hb7-val")}} into the "Note" Textbox`: 14 times in `record.json`, twice in `log.jsonl`, 25 times in the project library, in the step's error page and in `history.db`. A sign-in that fails one phrase early is the ordinary case.
- `if the "Nope" Button is visible, enter {{$mask("Hs3-skipped")}} into …`, in a test that passes: 8 times in `record.json`.

`[~mask: …~]` in the same place is masked in the record: its form says it. `$mask("…")` with the value written in it can be told by its form as well.

Two more places. `{{$mask(48151623)}}` leaves the number in the run's `resolve` event, so in `record.json` and the library: the mask reads texts, not numbers, and the menu offers masking on a number. And a run's folder keeps `spec.ts` as written; the guide says the file still holds the value, not that the record holds that file.

### 3. The test's own output folder holds what the record masks

Step 2f's call says that folder holds none in clear text while the run goes.

- **File names.** The picture after a step is named for its sentence (`after-enter-mask-Hp5-plain-into-the-Note-Textbox-….png`) and the bell's for what appeared (`appeared-heading-Hello-ZQ7x-Vault9-….png`). The second holds a real secret, from `{{secret: CARD}}`, whole; with step 3d's bell, which hears a line of text, it comes in an ordinary passing test. `ti.attach` gets the name unmasked (`src/steps/bell.ts`; `src/steps/apps.ts` does the same for an app).
- **`watch.ndjson`** keeps the sentence of a step that masks a value itself, 8 or 9 times in a one-step test, also after the value is known: `title` and `step` are not among the fields `push` reads (`WORDS` in `src/watch/watch.ts`). The copy in the record is masked.
- **`diagnosis.md`** of a failing test, twice. The e2e test leaves out `.md` files, and reads no file names.

`.playblocks/last-run.json` is listed under "Bugs" already.

### 4. Two files of a failing run hold parts of a secret

- **`perf-trace.json.gz`** keeps the path of every address the page asked for. A page that asks for `/api/<what is typed>` leaves each beginning there, 94 hits; only what follows `?` or `#` is cut (`src/steps/recording.ts`).
- **`diagnosis/ax.json`** holds one entry for each drawn line (`InlineTextBox`), so a secret the page shows over two lines stands there in two parts, each in clear. The entry above it is masked.

### 5. The menu item "Mask this value"

- **It is offered before the grammar has answered.** The right-click that selects a value also opens its menu, and the answer comes later (`askAbout` in `src/workbench/site/sentence.js`). On the name of `save "ada" as "login"`, and on the 3 of `click the "Go" Button 3 times`, the item is there the first time and stays while the menu is open; opened again, it is greyed. Chosen, it writes `save … as {{$mask("login")}}`, which is saved, and the run stops with `cannot stand here`. The call says the grammar is asked first; the same holds for the other items asked this way.
- **A text with a reference in it cannot be shown again.** `"A {{memo}} b"`, `"{{env:TOKEN}}"`, `"{{run,test:pw}}"` and `"{{secret: apiToken}}"` are masked, and then the menu has no item for them and they are not drawn as a secret: the block does not cut a reference that holds another (`segmentsOf` gives nothing). The unit test asks `pbPills.maskOf`, not the block.
- A text with `\"` or `\\` in it gets no item, for the same reason; a password may well hold one.

Ten kinds of value were masked and shown again as they stood, nothing is offered on true, false, null, an empty text, a slot in single quotes or a value read as a type, and a test with ten masked values passes, its check of what a field holds among them.

### 6. Guards that prove less than their lines

- **`HUE` can come back.** The map as it was, `{ do: 140, check: 28, … }`, with `this.setColour(HUE[kind])`, passes `npm run check:page-words`: a hue is read only where the number stands in the call. `setColour('steelblue')` passes too.
- **The bell.** With every line about a typed secret taken out of `src/steps/bell.ts`, `src/steps/typedsecret.e2e.ts` passes.
- **The second test of that file** imports `group`, which the library does not export, so it stops with `group is not a function` before the error it is about, and any failure satisfies it: with the masking of a step's error taken out it still passes. With `step` in its place it does what it says, and fails when the masking goes.

### 7. Small

- A verb that carries the tag `quiet` (`save`, `log`, `wait for`) is muted on the canvas and drawn in the full action colour in the Blocks tab.
- On pages in two columns, 33 of 2,306 elements that plainly show are marked covered, all in the two-column blocks: 12 links, 10 fields, 8 buttons, 3 labels. The call names a link over both columns, at 6 of 2,109. Tilted blocks give 8 of 2,299, nearly all at 3 degrees, and vertical writing 2 of 2,176; no call names these two.

## Each line, as run

### Step 2f, what stands beside something over two lines

- (1) `src/driver-browser/domsnap.test.ts` and `src/steps/wrapped.e2e.ts` pass; with `partsOf` giving `undefined` both fail.
- (2) Random pages, seven blocks each, of links, labels with boxes, buttons and fields among words: bold parts, line breaks, images from 8 to 50 pixels, padding, borders, larger type, text before and after from the style sheet, `line-height: 1`, right-to-left text, scales from 0.5 to 1.5, and in a quarter of the blocks a cover over all or part. Each element was asked of the page's own `elementFromPoint` at 275 points a line.

| Pages | Elements | Over several lines | Under a cover, not marked | Marked covered, a third or more of it shows |
| --- | --- | --- | --- | --- |
| The line's own layouts, 60 pages | 2,468 | 1,189 | 0 | 0 |
| The same, with the one box put back | 2,468 | 1,189 | 0 | 259 |
| Another 60 pages, on the newer code | 2,363 | 1,204 | 0 | 1 (a label partly under a real cover: its five points are) |
| Two pixels to one; clipped; flex; zoomed | 9,833 | 4,785 | 0 | 0 |

  `snap` on a page of wrapped links and labels lists each as plain, and the two under a real cover with the cover to dismiss.

### Step 2f, a secret as it is typed

- (1) The three guards pass. Put back alone, each fails the e2e test: typing without `whileTyping`, `push` without `words`, `recordEvent` without `withoutTyped`; and so do the trace's addresses, a kept page's address and title, and the events file left unmasked. The bell: finding 6.
- (2) Findings 1, 3 and 4. Every file of the project was read after each run, zipped ones and the library too. The pictures were looked at: a field, an echo and a text over two lines are blacked out. As the calls say, a page that keeps only a part for good (a field of six letters, a field taken away after five) shows that part everywhere; the step passes without a word that the field holds less than was typed.
- (3) A check about the past finds `Checking`, shown 60 ms after the last letter for a quarter of a second, and `Valid` after it; a text that never showed is refused.

### Step 3a

- (1) Refused, each by the check named: a colour in `sentence.js`; a role added to both files, of one word and of two, and one of the old value roles; `colour` taken off `mode`; `block` on a kind; a kind in a role no step's block has. Finding 6 for `HUE`.
- (2) Each of the step's 16 roles changed alone in a running Workbench, and every colour drawn compared. `--role-action` changes the action blocks, their words and the verbs, actors and adverbs of the Blocks tab, and nothing else; the others change only what their texts say, and an `until` phrase with its thing is in the repeating colour. Not seen: the words kept as written, and the two roles of an offer, which is drawn as an image.
- (3) `src/workbench/maskvalue.e2e.ts` passes. By hand: findings 2 and 5.
- By search, `HUE`, the value roles and the list in `wb.blocks` are nowhere. `wb.blocks` names the right block for 16 words of 14 kinds.

Not tried: masking a value typed into a desktop app, and a secret typed on a live session, which step 5b takes.
