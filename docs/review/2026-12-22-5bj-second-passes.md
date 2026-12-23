# Step 5bj: the second pass of step 5ar

Chat `pass-5bj-1222`, 2026-12-22. This chat built none of what it checks. It proves the line of step 5ar (the rest of what pass 5ab found: signs, cut names, a reference with nothing in it, secrets a page says again) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `3fd4a1da`, on Linux with the installed Chrome (159), Node 22.24, two cores. The main case of findings 1, 2, 3, 4 and 6 was run again at `e9fceafe` (steps 5au and 5bf in it) and stands. "Older" means that step 5ar did not bring it. Each put-back was made alone in a scratch copy. The pages are this chat's own, the components of five real libraries, and 14 real pages (those Mozilla's Readability keeps for its tests, without their scripts and style sheets). Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the nine put-backs | hold: each fails a guard, for the reason the line gives |
| (2) signs on five libraries, light and dark, at 1, 1.25, 1.5 and 2 | a sign that stands still and has a shape PlayBlocks knows rings, live and after the run, and nothing rings on tables, count badges and buttons but what the calls name. **Not clean: a toast that fades in and a large sign on a dense screen ring nothing after the run (finding 5), and Ant Design's warning never does** |
| what the scan of 50 pictures costs | 1.2 to 2.3 s with each picture looked through whole, half of it to unpack them; 7.3 s at a density of 2. It may take 2 s, and says what it did not reach. A run asks only what changed, which is far less |
| (3) names on 17 pages | each of 147 cut names is marked, and an action refused by one gives the whole, which works for 130. **Not clean: a check never gives it, and a check that something is gone holds (finding 6)** |
| a marked guess is no name a step takes | holds: 171 of 185 are refused, and 14 are the real name of a neighbour, which is what the step finds |
| (4) `{{name}}` with 18 kinds of thing in it, in 64 wordings | holds: a page and a session give one answer in some 1,500 runs, but for a check of the past, which a session refuses. **What the answer says is not always so (findings 1, 4 and 7)** |
| (5) ten real input masks | holds for a text, a list of marked groups, the title, the console and a request, and the value typed after it is told as it is. **Not clean: an attribute, and groups in cells (finding 2)** |

The line cannot be struck yet. **To fix first: 2, a secret in clear, with a mend of a few lines that was tried; and 1, a check that always passes, which step 5ar brought.** Findings 3, 4 and 7 are older, and in each a step passes having done nothing, a part, or something else than it says.

## Findings, most important first

### 1. `{{d}} does not exist` holds while the thing stands on the page

```ts
await pb('ensure the "Saving" Dialog is visible as "d"');
await pb('click the "Hide" Button');
await pb('ensure {{d}} does not exist');               // passes
await pb('ensure the "Saving" Dialog is visible');     // passes too
```

A name given with `as` is its line's alone, so by the third line `{{d}}` holds nothing, and what holds nothing does not exist. The test can never fail there.

| | In a test | On a live session, where a name stays |
| --- | --- | --- |
| `ensure {{d}} does not exist`, the dialog open | **passes** | fails, rightly |
| `if {{d}} does not exist, click the "OK" Button` | **clicks** | does not |
| `ensure {{d}} is not visible` | stops: `{{d}} found nothing` | fails, rightly |
| `ensure {{eror}} does not exist`, a name misspelt | **passes** | **passes** |

So an agent that tries the line on a session sees it work, and writes a test that checks nothing. `check` and `hints` say nothing of the file. Before step 5ar the line failed each time, which was wrong too, but was seen. The step's first call chose this and marks it as its most doubtful.

My recommendation: `does not exist` of a name that nothing was ever saved as stops, as `is not visible` does, and says that a name given with `as` is its line's alone (`save the "Saving" Dialog as "d"` keeps it). `if {{x}} exists` may ask of any name, and a part that is not there (`{{orders[0].paid}}`) does not exist, as today. And the save check names a reference that no line of its file saves. Not tried.

### 2. A secret that a page says again in an attribute, or in cells, stays in clear

The key `tr4vq9zk2mw7` is typed into an ordinary field, and the page says it again in groups:

| Where the page says it | What is left |
| --- | --- |
| `<p title="TR4V Q9ZK 2MW7">`, and a `data-…` attribute (an `aria-label` is read as a text, and is masked) | **in clear in the kept pages** (`frames/`). With Cleave, IMask and Inputmask too, where the field groups it with `-` and the attribute with a space |
| `<td>TR4V</td>`, each cell on a line of its own in the markup | **in clear in the kept pages and in the picture**; at `e9fceafe` in `log.jsonl`, `record.json` and `screen.jsonl` as well |
| the other 20 ways: a text, marked groups, lines, the console, the title, a request and its answer, an error, a frame, a shadow root open and closed, the address, an option, a drawing, a toast … | masked, and covered in the picture |

The cause is one line, in `maskedFile` in `src/steps/frames.ts`. It asks `pageSays` of the markup with its tags taken out: the attributes go with the tags, and the line break with its indent between two cells is more than the three signs that `APART` in `src/template/typed.ts` allows.

Tried in a scratch copy: the attributes' values are asked as texts of their own, and a run of white space counts as one. Then no file and no picture holds the key, and `saidagain.e2e.ts` passes. The guard wants both cases, with the pictures looked at.

### 3. `enter` types nothing into a field whose mask always shows, and passes (older)

IMask with `lazy: false`, which shows `____ ____ ____ ____` in the empty field:

| The line | What the field holds after it |
| --- | --- |
| `enter "4539148803436467" into the "Key" Textbox` | **`____ ____ ____ ____`, and the step passes**, in a test and on a session |
| `set the "Key" Textbox to "…"`, `paste "…" into …` | `4539 1488 0343 6467` |
| a click and the keys by plain Playwright | the same, right |

A card, a key and a code are alike. `enter` presses End before it types, and past the end of such a mask there is no room, so the script drops each key. A click alone leaves the caret where the mask wants it. Cleave, Inputmask and react-number-format take the text.

My recommendation: a text that leaves the field as it was fails the step, and says that the field took none of it; and End is pressed only where the field held something a person wrote. Not tried.

### 4. A loop over what a line saved goes through the last alone, and passes (older)

On four rows:

| After `save every Row as "rows"` | Rows it works |
| --- | --- |
| `for {{rows}} as "r", click the "Pick" Button in {{r}}` | **the 4th alone** |
| `for all of {{rows}} as "r", …` | **the 4th alone** |
| `for {{$all(rows)}} as "r", …` | all four |

That `{{rows}}` is the last of what was saved is written in the guide, and right where one value is asked for. But step 5ar's call says that `for {{orders}}:` goes through a saved list item by item, and the usual way to have a list is to save it by a line. `for all of` says all in so many words. My recommendation: where a loop goes over a name, it goes over all that was saved under it, as `$all` gives it; a list kept whole, or from a data file, is as today.

### 5. After the run, a toast that fades in and a large sign ring nothing

| | Live, in a whenever line | After the run |
| --- | --- | --- |
| Material UI's toast, dark; Fluent's toast, dark | rings | **nothing**, and the failed test's last picture shows the sign in full |
| at a density of 1.5: Ant Design's Result (error and warning), Fluent's error bar | rings | **nothing**, the same |

The bell takes its picture as the toast comes, with the sign at a tenth of its colour. The next one differs so little that only a few cells of it count as changed, or it is not taken at all; and only what changed is looked through. On a dense screen the bell's pictures are in the screen's dots, and a live look is in CSS pixels: a sign of 72 pixels is over the 96 dots that `SIDE` in `src/records/signs.ts` allows, and Fluent's error sign, a diamond, passes for an octagon only where it is small. Which toast is missed hangs on the moment: at 1.5 both ring.

Tried in a scratch copy (`src/records/evidence.ts`): the pictures of a failed test that the bell did not take, its last above all, are looked through whole. Then both toasts ring, and the tables, buttons and count badges stay quiet. It costs one picture more.

Signs of a warning or an error that ring nothing, live or after, and that the step's calls do not name:

- **Ant Design's warning, in five of its six places** (the alert, the message, the notice, the dialog, a field): a yellow circle with an exclamation mark. Carbon's plain warning is the same. A red one is known; a yellow one is not looked for.
- **Fluent's dark warning,** an orange sign on a dark orange bar: the bar has colour enough to hang together with the sign. At 1 its dark error bar and field are missed too.
- **Fluent's sign beside a field with a warning,** 12 pixels large.

The calls do name a white sign on a red banner. It is worth knowing how common that is: Material UI's own way to draw a toast (`variant="filled"`) rings nothing in any size or theme.

What rings with nothing wrong is a cross in a red circle, as the calls say: Ant Design's `Cancel order` button, and the cross of each red chip of Material UI's.

### 6. A cut name: only an action says the whole one

`snap` shows `link "Trains in the north stand still for a third day as the snow keeps falling, and r…"`. With that name:

| The line | What it says |
| --- | --- |
| `click`, `hover over`, `enter`, `get`, `save`, a place in front | the whole name, and with it the line works |
| `ensure the "…" Link is visible`, `exists`, `contains "snow"`, `is empty`, `wait for …`, `for every …`, `in the Row containing "…"` | **`it may not be on the page`**, or that nothing matches the description yet: 462 of 462, in a test and on a session |
| `ensure the "…" Link does not exist`, `is not visible`, `no "…" Link is visible`, `if the "…" Link is visible, …` | **holds, with the link there** |

A check is what an agent writes from an outline, and the last row is what it writes for a thing it just deleted. My recommendation: every refusal by a name goes through the one place that knows of it (`goesOn` in `src/snapshot/query.ts`); and a check of absence by a name that ends with `…` stops where the page has the whole one.

And the whole one is not always whole: a page is read with 200 letters of each name, so of a longer one the refusal gives the first 200 with no mark, and the step refuses that as `an aria-label or another hidden name`. The call says up to 500 letters.

### 7. A row named by its place, once gone, is the next row (older, and so with step 5bg in)

Four rows; `save the last Row as "x"`, and that row is taken away. At `a18e68c2`:

| The line | What it does |
| --- | --- |
| `click {{x}}`, `click the 1st "Pick" Button in {{x}}`, `in {{x}}, …`, `for {{x}}, …` | **presses in the third row, and passes** |
| `ensure {{x}} is visible`, and `ensure {{x}} does not exist` | **both hold** |
| the same with `save the Row containing "Dee" as "x"` | right: `{{x}} is found neither by its identity nor by its description` |

What is not found by its identity is looked for by the words that named it, and `the last Row` fits whichever is last now. My recommendation: words that say only a place in an order (`the last`, `the 4th`) find nothing again; the row's own words or its keys do. Then the first two lines of the table stop as the third does. Not tried.

### 8. Small points

- **A place in `{{x}}` that is a value:** `in {{x}}, click the "Pick" Button` says `a value cannot be acted on`. `click the "Pick" Button in {{x}}` looks for an `Element "["a","b"]"`, and so `ensure no "Pick" Button in {{x}} is visible` holds for a list, a map and an empty text.
- **An empty text names everything:** `wait for {{x}}` passes at once, and `click {{x}}` finds ten.
- **Of a name nobody saved, `is empty`, `equals ""`, `is not "Zed"` and `does not contain "Zed"` hold** (older; the last two are with step 5az).
- **`for {{x}}` runs once for a text, an empty text, `false` and a map,** where `for "Save"` is refused since a text is nothing to go through.
- **A field that drops letters of the secret** (a mask of digits alone, given an IBAN with a bank's letters in it): what the page says of it with other signs between is told in clear, in the log too. The field's own way is masked.
- **The whole name of a Cell under a heading** is offered by the refusal, and the step refuses it, since such a cell is called by its column. The refusal could say so.

## What was run

- (1) `emptied` put back fails `saidagain.e2e.ts` alone; `fieldsecret.e2e.ts` passes with it.
- (2) Material UI 5, Ant Design 5, Bootstrap 5, Carbon and Fluent 9, bundled from their packages: 56 states with something wrong and 14 pages with nothing, in two themes at four densities. The three over 1 by Chrome's own scale factor, since pictures of an emulated one are in CSS pixels. Then 21 of them and a clean page of each as tests that fail, at 1 and at 1.5, with a whenever line for each signal; and the signal beside every picture the run kept. The scan is timed over 50 pictures of 900 by 620 with no sign in them, since it stops at the first.
- (3) Three pages of this chat's own (names of 78 to 140 letters, two alike in their first 80, emoji across the cut, the page's own `…`, tickets, products) and 14 real ones: `snap` and `glance`, then each name in an action and in a check, with its dots and without. 89 cut names with a quote or a reference in them were not tried.
- (4) Nothing, null, an empty text, an empty list, `false`, 0, a text, a list, a map, an element, one named of several, one that is gone, saved ones, a list of saved ones, and one kept in another browser that is open, closed, or shows another page. The last three in a test alone, since a live session has one browser.
- (5) Cleave, IMask, Inputmask and react-number-format: cards, licence keys and an IBAN, said again in six ways, passing and failing, then cleared and typed over; and 22 ways of saying a key typed into a field with no mask. IMask's by `set`, for finding 3. Two of the IBAN masks were of digits alone by this chat's mistake, which is where the point on dropped letters comes from. Each file was searched for the letters and digits alone, whatever stands between them, with the tags in and out; the pictures of the 22 ways were looked at. A run in which the secret was never set gave a clean answer too, and was thrown away: such a search wants a check that the secret was typed.
