# Steps 5bk and 5bl: the second passes

Chat `pass-5bs-1222`, 2026-12-22. This chat built none of what it checks. It proves the lines of steps 5bk (a Text whose words run over elements in it) and 5bl (what Playwright cuts of a secret, a mask's time, a secret in a screen block's file or said again by a page) under "Second pass" in `docs/open-items.md`, by running the program as each line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `6fca094c`, on Linux with the installed Chrome (159), Node 22.24, two cores. The main case of findings 1 to 8 was run again at `179d6e95` (steps 5bi, 5bm, 6b-5, 6b-6 and 6c-2 in it) and stands. "New" means that the step brought it, "older" that the tree before the step does the same; the commit in front of each step was built beside it where that was in doubt. Each put-back and each mend was made alone in a scratch copy. Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| **5bk** (1) the guards and the twelve put-backs | they pass, and eleven fail a guard. **`readSo` giving false is noticed by neither**; `src/steps/drawnwords.e2e.ts`, step 5au's, notices it |
| (2) random pages against a model read by plain script | holds: 586 cuts of words on 84 pages, 16,816 answers, in a test and on a session. The 104 that differ are one page whose markup the browser rearranged, words drawn by a style that the call says are found alone, and faults of the model, each read. In the past: 498 questions on 11 pages, none wrong. **But the pages had no words that are not shown yet, no fields and no dialogs: findings 1 to 4** |
| (3) every member of five types beside Playwright | holds for a Link, a Row, a Textbox and a Dropdown: 18 descriptions, 11 or 12 readings off each. An Image holds no words, so none is found by them |
| (4) `no Text contains …` on 30,000 elements | holds: 2.3 to 4.3 s in a test for the first look and 0.7 s for a look at the same page, 3.2 to 5.3 s on a session, with the words there and not, flat and 20 deep. The tree before took 27 to 33 s, and passed with the words there |
| **5bl** (1) the guards and the ten put-backs | nine fail a guard. **`maskIn` looking for `/\S*%\S*/g` is noticed by none** (small points), and `saidagain.e2e.ts` fails 3 times of 14 with nothing else running (finding 11) |
| (2) a key across each place where Playwright cuts | 33 places in plain code and in a line, eight kinds of key, known first and last, eight reporters, and Playwright 1.50, 1.56 and 1.65, whose cuts are the same. **Not clean: findings 6, 7, 8 and 9.** On a session nothing is left in what an agent is told |
| (3) a failed check on 1 MB | ten shapes in plain code: 3.9 to 7.2 s with a secret known, 2.6 to 3.4 s with none. On a page 8 to 9 s, as with none; in a line and a reply 4 to 10 s. One shape takes 50 s (small points) |
| (4) screens over a table, a form, a dialog and a list, 14 pages in three looks | holds: nothing of the key in `screens/`, and with another key the check passes. Another element in the place is noticed where something but the secret tells it. **A screen that compares how the page looks fails on every later run where the secret is known only at the end (finding 10)** |
| (5) a typed key said again in 64 ways | 52 clean, in every file and every picture; two of the rest show it backwards or one group of it alone, which nobody claims. **Not clean: fields of its own for each group (finding 5, three ways), and seven small ones** |

Neither line can be struck yet. **To fix first: 1, a check that passes over words nobody sees, with a mend that was tried (step 5cb has it); then 5 to 8, secrets in clear (step 5bw has them).** Finding 3 is a check that cannot fail, and older.

## Step 5bk

### 1. How many Texts say something counts those nobody sees yet (new)

Two tabs, the second not open, and `<p>Payment failed</p>` in its panel:

| Line | Before the step | Now |
| --- | --- | --- |
| `ensure any Text contains "Payment failed"` | fails | **passes** |
| `ensure no Text contains "Payment failed"` | holds | **fails**: it holds for 1 of 21 |
| `ensure the Text containing "Payment failed" is not visible` | holds | holds |

So too with words in a closed `details` and in a menu that opens under the mouse, in a test and on a session. `docs/principles.md` says that what is not shown is not there.

The cause: `check` in `src/lexicon/evaluate.ts` counts the Texts found by the words said, and a Text not shown yet says its own words (`wordsIn` in `src/snapshot/query.ts`), so that a click can tell what would bring it up.

Tried: those found so are kept only where they are visible (`state(n, 'visible')`). Then all of these are right, and `holds.test.ts`, the unit tests of `src/lexicon` and `src/snapshot`, `runover.e2e.ts`, `drawnwords.e2e.ts` and `stateparity.e2e.ts` pass. The guard wants a tab, a `details` and a menu.

### 2. A field's label is a Text of the field too (older; new in a count and in parentheses)

On `<label for="a">Email address</label> <input id="a">`:

| Line | Gives |
| --- | --- |
| `ensure exactly 1 Text contains "Email address"` | **it holds for 2** (before the step, 1) |
| `click the Text containing "Email"`, `ensure the "Email address" Text is visible` | 2 elements match, as before |
| `get (the Text containing "Phone") text`, on `<label>Phone <input></label>` | **an empty text**: the Text is the field |

So on any form a label cannot be named as a Text. The words a field shows (`data-pb-shown`) have its label among them, and `wordsIn` takes them all for the field's own.

Tried: `wordsIn` leaves out the text of the field's label. Then all of these are right, a placeholder is still found, and the tests named in finding 1 pass.

### 3. What a place says itself is not in it, so `no Text` always holds there (older)

| Page | Line | Gives |
| --- | --- | --- |
| `<div role="dialog" aria-label="Note">Order kept</div>` | `in the "Note" Dialog, ensure no Text contains "Order kept"` | **holds** |
| the same | `in the "Note" Dialog, ensure the "Order kept" Text is visible` | fails: is not visible |
| `<div role="alert">Card <b>refused</b> today</div>` | `in the Alert, ensure no Text contains "Card"` | **holds**; with `"refused"` it fails, rightly |
| `<li>Buy milk</li>`, `<td>Ada</td>`, `<section>Net 40 …` | the same in the Item, the Cell, the Section | **holds** |

`ensure the "Note" Dialog contains no Text containing "Order"` holds too, beside `ensure the "Note" Dialog contains "Order kept"`. The Text is the innermost element that says it, which here is the place, and a place holds only what stands in it. Whoever writes the line sees the words in the dialog, and the test can never fail. My recommendation: where words are asked for in a place, the place is one of the Texts in it where no element in it says them. Not tried.

### 4. `no Text contains the "Ada" Link` holds while the Text that contains it is found (older)

On `<span>Paid by <a href="#x">Ada</a></span>`, `ensure the Text containing the "Ada" Link is visible` holds, by the step's own guard, and so does `ensure no Text contains the "Ada" Link`. `any Text contains …` fails. The same for an Element, for `a Link` and for a Text in a Text. A count asks only the Texts no other is in, unless the claim is one of words (`wordFilters` in `src/lexicon/evaluate.ts`).

Tried: a claim that a thing holds another counts as one of words does. Then all four are right, and the tests named in finding 1 pass.

## Step 5bl

### 5. A key shown again in fields of its own stands in every picture (older)

A key typed into one field, which the page then shows in three fields of four letters, or in twelve of one: a licence key, a voucher, a code. The picture after each step, the picture of the failure and `pb-shots/` show it whole. The kept pages hold it as what each field holds (`data-pb-value="TR4V"`), and `screen.jsonl` has the twelve letters with spaces between them.

A code of six digits typed on through six boxes, as most sign-ins have it, is in clear the same way. A licence key typed on through four boxes is covered, since each field held letters as they were typed.

The cause: what the page says and what its fields hold are asked apart, and each field alone (`fieldTexts` in `src/steps/frames.ts`). Cells are read on from one to the next, fields are not. My recommendation: fields that stand side by side are read on as cells are, and where that gives the secret each of them is covered. Not tried.

### 6. Playwright cuts an address in front of a quote, and half the key stays (left)

```
waiting for response "https://shop.test/o?t=word word word woQuokka-99-…"
```

This is what a `page.waitForResponse` or `waitForRequest` that runs out of time says of an address with a key in it. It stands in `error-context.md`, `record.json`, `junit.xml` and every other report, known first or last. A pattern is cut the same way (`/shop.test.o.…/`). Playwright cuts both after the 49th letter (`trimUrl`), and the address of a page that is still loading after the 199th; no run here showed that last one. `cutsIn` in `src/template/masking.ts` knows a `…` in front of a tag's end and at a text's end alone.

Tried: it takes a `…` in front of `"` and `/` too. Then the key is gone, but where it is written into the address with signs of its own (`Ibqx%2241'h%5Cvron…`): how it begins is to be compared as it was before it was written into one.

### 7. A key that starts with a number is suggested without it, and the rest is told whole (left)

```
1) <p class="c">******</p> aka getByText('-Farnok-dwelm-5561')
```

The key is `7304-Farnok-dwelm-5561`. Playwright leaves a number at the start of a name out of the locator it suggests, so what stands there is no beginning of the key. It is so for a text, a button and all else that is called by its words, in every report. A card number in groups loses its first group the same way, and is masked by the reporter word by word.

Tried: how a value begins is told and asked without such a number too. Then nothing is left.

### 8. A secret of several words or lines stays where its white space or its quotes are written another way (left)

| Where | What is left |
| --- | --- |
| an element Playwright tells, where the page's markup breaks the line inside the secret | `<p>****** qvilt↵48 mqrbza↵ploven</p>`: all but the first word, in `record.json`, `error-context.md` and every report. Not only for a secret of several lines: `correct horse 12 battery` over two lines of markup loses its first and last word alone. `↵` and `⇆` are Playwright's signs for a line break and a tab |
| what `expect` compares, a secret of several lines | the last word of each line, where a colour's code touches it, in the JSON, HTML and blob reports; each line but the first in `junit.xml` |
| `error-context.md`, a secret with a quote or a backslash in it | pieces of it where it touches other letters: the reporter knows the value as it is, not as JSON writes it |

Tried: the two signs are white space for the mask; the reporter is told each value also with its white space as one space and as JSON writes it, and looks for it in the text with every white space as a space. Then the first and the third are gone. The second wants a colour's code to end a word (`WORD`), and `+ ` at a line's start to be no part of the text.

With 6, 7 and 8 tried together, `runnercut.e2e.ts`, `saidagain.e2e.ts`, `maskplaces.e2e.ts` and the unit tests of `src/template`, `src/records` and `src/snapshot` pass.

### 9. A secret that only a later line names stands in the blob report and in the output (older)

With the `blob` reporter, which is how the shards of a CI run are put together, `report.jsonl` in its zip holds such a secret whole: in the title of a step, the value of a `fill`, the error of a click the test caught, the name of a picture. It writes down each step as the step ends. What the test wrote with `console.log` before that line is whole in the JSON, JUnit and HTML reports too. `docs/open-items.md` says so of one line, one with a password whose field was never found. My recommendation: the output is masked at the test's end, as the errors are, and `guide/library.md` says that a secret is to be named before it is used where a blob report is made.

### 10. A screen that compares how the page looks fails on every later run (older)

`screen('Desk', …, { look: 'looks' })` on a page that shows a secret which a line after the block names: the run that records passes, and each later one fails, with the same secret on the same page: `the page is 70% alike to the saved screen (structure 100%, picture 0%)`. In a form it is 35%, `missing: textbox "Token ******"; new: textbox "Token ******"`. The saved picture and page are covered at the test's end, the ones they are compared with are not yet. My recommendation: what is covered in the saved picture is left out of the comparison, and names are compared as `reads` in `src/steps/screen.ts` does for elements. Not tried.

### 11. `saidagain.e2e.ts` fails now and then

3 of 14 runs on main with nothing else running. Its page writes to the console as the button is pressed, and what a page says within 300 ms of a secret's last letter is told as `[redacted]`, as `src/template/typed.ts` has it; the guard looks for `paid with ******`. In 25 runs of such a page 7 said `[redacted]`. The guard should wait before the press, or take either.

### 12. Small points

- **The guards of two put-backs.** `runover.e2e.ts` wants a line that names a Text by drawn words in front of its type (`the "42 kg" Text`). `told.test.ts` wants a long word beside a sign: each of its texts has a `%` all over or none, and `50% ` in front of 100,000 letters takes 5 s with the put-back.
- **Groups of the key where the kept page alone has them:** in buttons (`data-pb-shown="TR4V"`, beside a text that is masked), and in a link's address (`#TR4V%20Q9ZK%202MW7`; with `+` it is masked), and one in each of three attributes.
- **Groups in a frame, on lines of their own:** `watch.ndjson` in the test's output folder names two of them (`i "TR4V"`). The record's own files do not.
- **Groups with a word or a number between them** (a list of numbered parts, `TR4V then Q9ZK`): in the log, the record, a picture's name, the kept page and the pictures. The call takes white space alone.
- **A text with `…>` in it very often:** 1 MB of `<b>More…>` takes 50 s and not 3 s. For each such sign `maskCut` tries all of the 998 letters before it, where only a tag of that length can have been cut there.
- **A list item of which the key and a name are one text** (`<li>Ada 7304-Farnok… <button>Drop</button></li>`): when the key stands in Bob's item on a later run, the screen's check passes, since the whole text is left out as a key made of a secret. In a table it is noticed. The item's text could be saved masked and compared as a name is.
- **A soft hyphen is a letter to a line** (older): `Super&shy;cali` on the page, and `the Text containing "Supercali"` finds nothing.
- **`paste` tells the page of no paste** (older): it puts the text in, and a page that spreads a pasted code over its boxes on the `paste` event does not hear of it. `paste "{{secret:CODE}}" into the 1st Textbox` leaves one digit in the first box, and passes.

## What was run

- 5bk (2): pages made at random of paragraphs, lists, headings and quotes with bold, links, icons, line breaks, hidden parts, capitals and drawn words, nested to six deep. Each cut asked by `containing`, `starting with`, `that is` and a pattern, for the element and for its text; two things said of it by a list and by `that contains`; `no Text`, `exactly n Texts` and words that are nowhere. In the past: a block of the page taken away by a press, then `contained`, `was` and `no … contained` over the last 30 seconds. Beside them 125 lines by hand on a page of ordinary markup and one of forms, tabs and places, before the step and after it.
- 5bl (2): some 550 failing tests with PlayBlocks', the JSON, JUnit, HTML, blob, list, line and GitHub reporters; every file searched for any four letters of a key's words in a row, the zips opened. The keys: plain, with quotes and signs, of three lines, starting with a number, a card's, with accents, with signs outside the first plane, and with slashes and `=`. Left out: Playwright's trace, the browser's own performance trace, and the library's file, which holds the record again.
- 5bl (4): each of 84 tests recorded, run again with the same key and with two others, and with another element in the place.
- 5bl (5): 35 ways in attributes, scripts, templates, comments and what a style draws; 29 in lists, tables, grids, fields, buttons, boxes, components open and closed, and a frame. The groups were red, and each picture of the runs was searched for red.
