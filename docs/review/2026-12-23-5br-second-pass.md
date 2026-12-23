# Step 5br: the second pass

Chat `pass-5ci-1223`, 2026-12-23. This chat built none of what it checks. It proves the line of step 5br (a secret in a file's name, how long a failed check's message is, who started a request) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `9791fa5b` (no other step's code in it since), on Linux with the installed Chrome, Node 22.24, two cores. "Older" means that the tree before the step (`611536ae`) does the same, "new" that the step brought it. Each put-back was made alone in a scratch copy; the mends were tried together in another, in which the unit tests of the modules they touch, `links.e2e.ts` and `livepage.e2e.ts` pass. The app is the recorded window `orders.uia.json`. Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the eight put-backs | hold: each fails one, for its own reason. Seven beside them go unnoticed (small points) |
| (2) seven kinds of key, each in a test that passes, fails softly, fails, runs out of time and is retried | no file's name, no report and no picture holds one; every attachment stands in a step, a line's picture in its own, and every picture opens in the HTML report, in one merged from the `blob` report too. Not clean: two files attached under two secrets become one (finding 3, new), and what a first try showed and only the second says is a secret (finding 7, older) |
| (3) values of 1 MB, one long word, lists, objects, in a variable, a field, an element and an app | no message of a check is long, and none takes long (10 MB: 0.8 s). Not clean: in an app the value itself is cut and a check passes wrongly (finding 1, older), as it does for a long link on a page (finding 2, older); and what is said of two long texts or of a long list points to the wrong place or leaves out what decided it (findings 4 and 5, new) |

Beside the line, who started a request: right for a click's timer, a search as one types and a chain of seven calls. A page that asks again by a timer is told as the step's more often than before (finding 6).

The line cannot be struck yet: part 2 waits on 3, part 3 on 1, 4 and 5.

To fix first: 1 and 2, where a check passes over words that are there. Both are older than the step. Mends of 1 to 6 and of 8 were tried and are below.

## Findings, most important first

### 1. An app's value past 500 letters is not read, and a check passes over it (older; step 5cm)

A field that holds 1,048,584 letters and ends with `done`:

| Line | What it does |
| --- | --- |
| `ensure the "Name" Textbox does not contain "done"`, `ensure no Textbox contains "done"` | **holds** |
| `ensure the "Name" Textbox contains "done"`, `… is longer than 1000` | **fails** |
| `save the "Name" Textbox as "n"` | **saves the first 500 letters** |
| `ensure the "Note" Textbox is "…"`, where the field holds one word of 1 MB | **holds** |

The message shows the 500 letters with no `…` and no length, as if they were all. On a page and on a browser session each line is right. A note, a log or an editor's whole text is such a value.

The cause: `keptShort(value, 500)` in `src/driver-windows/uia.ts` cuts it as the window is read. A page's read does the same in its markup and holds the whole beside it for the step (`HeldRead`); an app's holds nothing.

Tried: `uiaToMarkup` gives the values it cuts by ref, and the driver's snapshot holds them (`holdRead`). Then every line above is right, and the message says `(1048584 letters)`.

### 2. A link, button, tab or option is not found by its words past 300 letters, and "no such link" holds (older)

A product's card that is one link: a title, a text, then `$19`.

| Line | Up to 290 letters | 320 and 600 letters |
| --- | --- | --- |
| `ensure no Link containing "$19" exists`, `… does not exist`, `… is not visible` | fail, as they should | **hold** |
| `ensure the Link containing "$19" is visible`, `click the Link containing "$19"` | right | **fail**: `no Link is called "$19" that a person can see (the name is only under the hood)` |

Of 36 lines 24 are right, all up to 290 letters, and 12 wrong. A check of the link itself (`ensure the 1st Link contains "$19"`) reads all of it.

The cause: `data-pb-shown` is cut (`keptShort(seen, 300)` in `src/driver-browser/domsnap.ts`), and the name match asks it whether a person sees the words.

Tried: it is written whole. Then all 36 are right. A Cell is still not found by its whole name (500 letters tried), and the refusal contradicts itself: `no Cell is called X`, `the page has 1 (X)`.

### 3. Two files attached under two secrets become one (new; step 5cd mends it)

```
for (const key of [first, second]) {
  writeFileSync('code.txt', …);
  await test.info().attach('code ' + key, { path: 'code.txt' });
}
```

Both copies are renamed to `code--<hash of where it came from>.txt`, the second over the first. Every report and the record show the second's content for both, and the first is lost. It is so whether the secrets are known by then or only later. Before the step both stood, under names that held the keys.

The cause: `#renameCopies` in `src/records/reporter.ts` does not ask whether the name is taken.

Tried: a taken name is numbered (`2-code--….txt`). Then both contents stand in the test's folder, the record and `own.json`. Step 5cd, which has the function open, has taken it, with a guard; it is not on main yet.

### 4. "They differ from letter N on" counts what the comparison passes over (new)

`is` lets white space go, and `loosely` capitals too. The message does not:

| The two texts | What it says | Where they part |
| --- | --- | --- |
| one has two spaces at letter 1000, and another last word | `they differ from letter 1001 on` | 2505 |
| one begins with a line break, and has another last word | `they differ from letter 1 on` | 1501 |
| `is loosely`, a capital at letter 1001, and another last word | `they differ from letter 1001 on` | 2505 |
| two spaces in the first 500 letters, and another last word | nothing: what is said of them differs, by the two spaces | 1011 |

A reply that is laid out in another way than the text it is held against is the common case, and there the message sends its reader to a space.

Tried: `partSaid` is given the two as the comparison sees them (`seeText` with the line's adverb). Then all four say where they part.

For two lists or objects the letter is one of their JSON without spaces, which nobody is shown: `(they differ from letter 393912 on)` for lists whose 15,001st items differ. For lists my recommendation is the first item that differs, `(they differ from item 15001 on)`; for lists of two lengths the message says both lengths already.

### 5. Of a list of more than ten, the message leaves out what decided it (new)

| Line | What it says |
| --- | --- |
| `ensure "{{has}}" contains all of ({{names}})`, where one of 32 is missing | `to contain all of ("n0", … "n9", … 32 items)`: ten that are there |
| `ensure "n4000" is none of ({{ids}})` | `to be none of ("n0", … "n9", … 5000 items)`: ten that it is not |

Before the step the whole list stood there, so the missing one could be looked for; it was never named.

Tried: after the count, the first three further on that decided it: `… 32 items, and not "zebra"`. `any of` needs nothing more, since none was met.

### 6. A page that asks again by a timer is told as the step's, now between steps too (new in how often)

`function poll() { fetch('/orders'); setTimeout(poll, 450); }`, two such and one that asks again as the answer comes, then a click on a button that does nothing: of the requests in the 4 s after it, 7 are told `cause: step`, where the tree before told 1. Only at `dense`, and only while the page is young: from its fifth round on a chain is the background's, and `setInterval` always is.

Tried: a function that stands in its own stack again (`poll < setTimeout poll`) is a repeat. Then none is, and a click's timer, a search as one types and seven calls in a row are still the step's. A call that is tried again after an error would then be the background's from its second try.

### 7. What a first try showed, and only the second says is a secret, stays in the first (older)

A test that shows a key, fails, and on its second try gets to the line that keeps it secret: the first try's step titles, record, kept pages and pictures hold it, and so do `own.json`, `junit.xml` and the HTML report (36 files). The same goes for a secret that only a later test names (16 files). Nothing says so.

The reports are written at the run's end, so what they are told of earlier tries can be masked again then; the record and the pictures of a try that is over are files by then. My recommendation: mask the reports and the records' texts again at the run's end where a new secret was told, and say in the guide that a picture of an earlier try stays, since the worker that could paint it over is gone. Not tried.

### 8. A long name of an attached file makes a run that passed fail (older; step 5cd mends it)

`test.info().attach(name, { path })` with a name of 70 Chinese letters: Playwright's copy has a name of 255 bytes, the most a file may have, and the record puts `0-` before it. `onTestEnd` throws `ENAMETOOLONG`, the test has no `record.json`, and `playblocks test` says of two tests that passed `playwright could not load the tests` (exit 1). With plain letters it is a name of 209 or 210; a longer one Playwright refuses itself. The step's own pictures and captions can be of any length now, since they are no copies any more.

Tried: the record's name is cut from its front to 240 bytes. Then the record is whole.

### 9. Small points

- **A check by `ends with` says nothing of what is there** (older): `ensure the "Note" Textbox ends with "gone": it holds for 0 of 1`, of a field and of a section. Of a value it says the first 500 letters, and never the end, which is what was asked.
- **`does not contain` says how the text begins,** and not from which letter on the words stand. That number gives nothing of a secret away, as the call has it for two that part.
- **A text with a line break in it tears the message** (older): `it shows "Log`, then `Possible cause: …`, then the rest of the text and its quote. Tried: said as every other value is (`valueShort`), it stands on one line.
- **`contains` on an element that is no field says 80 letters and no length,** where a field says 500 and how long it is.
- **A long object says no length,** where a text and a list do, and its bracket stays open: `{ "note": "word word… to be "5"`.
- **A letter is counted as the program holds it:** 400 emoji are `800 letters`.
- **An app's Button named by a text of 1 MB** ends in `Invalid regular expression … Stack overflow`, a message of 1.4 million letters (older).
- **A name of the test's own stays:** a file it named itself and pushed to `test.info().attachments`, and the ending of a file it attached (`own.Kv7-…`), which Playwright's copy keeps.
- **ReportPortal is told a step's line as the step begins,** so a word in it that only a later line keeps secret is there in clear (older). The pictures it gets are the same as before the step, in five kinds of test.
- **A picture of what appeared** stands in the HTML report under `After Hooks > Fixture "_pbTest"`, not in the step it appeared in (older). All others stand in their step, one level higher than before, without Playwright's `Attach …` between.
- **No guard notices:** the record's own name for a copy (`#copyName(a) ??` in `src/records/reporter.ts`, which tells only beside the `blob` report), a copy renamed where the project has that report (`#toldPaths` there; step 5cd is at it), and a long text said whole by a dialog, a field in `contains`, an element in `is`, `it holds "…"` and `ensure {{x}}` alone (five places in `src/steps/checks.ts`; `longvalue.test.ts` asks values alone).

## What was run

- (1) The guards once: 15 unit tests, and `shownsecret`, `links`, `livepage` and `reportportal` on Chrome. The eight put-backs of the line, and ten beside them. Noticed beside the line: the step's own time in `#causeOf`, a session's page not given to `ownInputStart` (`livepage.e2e.ts`), and `shown` in `src/lexicon/reading.ts`. What each failed with was read.
- (2) Keys: plain; of signs (`Xq+31 dz/58&%_<k>`); of three words; of Cyrillic, Greek and Chinese letters; of signs alone; of emoji; of digits. Each in a line, a caption of a whole picture and of a part, a value typed, a value held against another, a step's title, and four files and texts a test attaches; kept secret by the last line alone, or by the last before the test fails, hangs or is tried again. 35 tests, with the reports `json`, `junit`, `html`, `list` and `github`; the keys of signs also with `blob`, merged. Looked for in every file left, by its name and its text, packed ones opened: the key, and the key as a file's name, an address, JSON, HTML and base64 write it. The pictures (about 1,000) were asked for the colour the pages draw a key in. The HTML report was opened in Chrome at every try of every test.
- By hand: the key told in a hook, on a page that is closed, by a second try; a long value cut inside a key at every other letter, spaced and as JSON, with keys of words, of signs and of Chinese letters: nothing of one is left.
- (3) About 120 lines on 40 values, on a value, on a page, on a browser session and on the recorded window with 1 MB in two of its fields; the lines on lists and on two texts that part on the tree before the step too.
- Who started a request: two pages at `dense`, one that polls in four ways and one that is quiet, on both trees.
- ReportPortal: a fake server, five tests (a soft failure in the middle, a failure, every picture, a key, a test that hangs), on both trees.
- Not run: the put-back of a picture decided as its step ends (`src/steps/reportportal.ts`), which the line does not name; anything on a real Windows app.
