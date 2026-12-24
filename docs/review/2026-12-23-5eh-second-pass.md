# Step 5eh: the second pass

Chat `pass-5eu-1223`, 2026-12-23. This chat built none of what it checks. It proves the line of step 5eh (secrets in attached files, as numbers, over a socket, said in groups, cut in their middle) under "Second pass" in `docs/open-items.md`, by running the program as the line says, and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `2873cd9d` (step 5do in it), on Linux with the installed Chrome, Node 22.24, two cores. The main case of findings 1 to 7 and 10 was run again at `c277b66f` (steps 6c-11, 5ed, 6c-12, 5dn and 5dv in it) and stands. "New" means that the step brought it, "older" that the tree before the step (`be2e7955`), built and run beside it, does the same, "left" that the step's own words reach it. Each put-back was made alone in a scratch copy; the mends were tried together in another. Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the put-backs | the guards pass, and 27 of the line's 28 put-backs fail theirs. **That of an address cut before it is masked fails only where the `…` is left out too (small points), and `typedsecret.e2e.ts` was red in 2 of 37 runs (finding 8)** |
| (2) files | 23 kinds of file, each by path, by body, as bytes, and pushed from the project's folder and from the test's: 115 in a test that knows its secrets first, as many in one that knows them last, and a retry. With `preserveOutput` each way, on Playwright 1.50, 1.65 and 1.66, no record and no report holds one, the reports merged from `blob` have each file, and the project's own files are as they were. **Not so for a text with a byte in it that is none (finding 2), and one long text in JSON stops the reporter (finding 1)** |
| (2) a card as a number | holds in JSON, YAML, a HAR, a `save`, a log line, a call's answer, a print, a page's answer and a comparison. **Not where the test has it in groups and the order has it as a number, or the other way round (finding 3)** |
| (3) a key in groups on a page | of 63 places and ways of parting it, 57 told it before the step; 8 do now, 7 at `c277b66f`: **findings 4 and 10** |
| (3) words that are no secret | none lost by chance: not one place in 300 pages of 400 numbers and 288 texts with 1 or 20 keys, cards, phone numbers or account numbers known, nor in 60 of each with 300. **A password that is a word and a number takes the page's own words with it (finding 9)** |
| (4) time | holds for a run: 40 tests with 300 secrets take 60 and 64 s where they took 62 and 67. A page of 4.4 MB costs 0.4 s more each time it is kept, 0.9 s with 300 secrets. **A long attached file costs much, in a project that knows no secret too (finding 6)** |

The step does what it says: what its line lists is gone. The line cannot be struck yet. **To fix first: 1, 2 and 7, where a run fails or a secret stands whole in the record and the reports, then 3.** Mends of 1 to 7 and of the first two small points were tried together, some 170 lines, and leave nothing of these but where it is said; 10 is half mended.

## Findings, most important first

### 1. One long text in an attached JSON file stops the reporter (new for a `.har`, urgent; step 5fh)

A test attaches a record of the network that holds a film, a bundle or a picture (`"text":"…"`, base64, some 8 MB):

```
RangeError: Maximum call stack size exceeded
    at maskedJson (…/dist/records/masked.js:78:17)
  2 passed (3.5s)
  1 error was not a part of any test, see above for details        exit 1
```

Every test passes and the run fails. That test has no record, no log and no history, and its file keeps its secrets in the test's folder. It is so in a project that knows no secret. Before the step only a file called JSON was read so; now every file that may be JSON is. `playblocks test` says "playwright could not load the tests".

The cause: the pattern for a text in quotes in `maskedJson` (`src/records/masked.ts`), `"(?:[^"\\]|\\.)*"`, keeps a place for each letter. It holds 7 MB and not 8.

Tried: a quote is looked for and the text's end found from it (`indexOf('"')`, an even number of `\` in front), 25 lines. 64 MB in one text take 2 s. A pattern that takes the plain letters at once (`[^"\\]*(?:\\.[^"\\]*)*`) is not enough: it stops at a text of 12 MB with many line breaks.

### 2. A text with one byte in it that is none stays in clear (new and older, urgent; step 5fh)

| Attached | Before the step | Now |
| --- | --- | --- |
| `.txt`, `.log` or a body, with one zero byte in it (a program's output, a log cut by a crash) | masked | **whole** |
| the same with one byte that is no UTF-8, the secret with an `ö` in it | masked | **whole** |
| `.properties`, `.sql`, `.env`, `.out` or no ending, in an old charset, one `ö` anywhere | whole | whole |
| the same in UTF-8, cut in the middle of a letter | whole | whole |
| a text in two bytes a letter, the high one first (`feff`) | whole | whole |

Whole means in the record's copy, `library.db`, the HTML report, the shards' report and the test's folder, known first or last. The cause is `writtenIn` in `src/records/textfile.ts`: a zero says that nothing is a text, whatever the file is called; one byte that is no UTF-8 makes it a text of one byte a letter, or none. Its unit guard asks for the first and the third as they are.

Tried: a zero counts only where the kind does not say that it is a text; a text in UTF-8 is read as one round the bytes that are none, and these are written back as they were; any other without a zero is read a byte a letter, whatever its kind, which changes nothing in bytes where no secret is found. Then all five rows are clean, and 23 kinds of file and a film come out as before. Left as they are: a list parted by zeros under a name that says nothing (`env -0` in a file with no ending), and two bytes a letter with no mark in front.

### 3. A card or a key that stands in other groups than the test has it is told, but on a page (left, urgent)

| The test knows | The run holds | |
| --- | --- | --- |
| `4929 1876 5528 3071` | `{"card":4929187655283071}`, attached | whole |
| `4929 1876 5528 3071` | the same order saved and logged: `record.json`, `log.jsonl`, the events file | whole |
| `4929 1876 5528 3071` | `card 4929187655283071` in an attached text | whole |
| `4929187655283071` | `card 4929 1876 5528 3071` in an attached text | whole |

Known first or last, in every report. The step's first call says "in any text of the page", so this is what is left beside it, but test data has a card in groups as often as not, and a service answers with its digits.

Tried: the reporter knows the letters and digits of each value (`letters` in `src/records/told.ts`, step 5dm) and asks them of a code's boxes alone; asked of every text too, for what `knownApart` takes and with three signs at most between two letters, all four are clean, in 16 lines. It has its price on a long file: 48 MB of JSON take 27 s where they took 24 with 4 secrets known, and 49 where they took 26 with 300.

### 4. What only the rows of the watch say in groups is not heard, or heard too late (left)

The test knows its key last, and a page says it in groups in one place alone:

| Where the page says it | What holds it |
| --- | --- |
| its own address, changed by a script (`/orders/C2ZP%207MJ9…`, `#key=…`) | the address of the kept page: the record's frame and the HTML report |
| in front of or after an element, by a style (`::after`) | the kept page and its style sheet, in both |
| a request's address, an answer's header, a popup's address | Chrome's performance trace: the record, the HTML and the shards' report |
| an element out of sight | `watch.ndjson` in the test's folder (`"where":["p \"Hidden N5TR 3CX4 ZF8K V6TH\" #hid"]`): in a test that passes, and in one that ran out of its time though it knew its key first |

Two causes. A test ends by writing its performance trace, then its pages, and only then hears its rows again with what it knows by now (`endOfTest`, `writeHeldFrames` and `finishWatch` in `src/steps/fixture.ts`). And `withoutTyped` in `src/template/typed.ts` goes back before it looks into a list or a map where nothing was typed, so `where`, `args`, `stack` and `headers` are never heard in groups.

Tried: the rows are heard as the test ends, before anything is written; a list and a map are looked into; a kept page's address and title are heard with its text, and `data-pb-before` and `data-pb-after` with its attributes. 14 lines, and all of the table is clean.

### 5. A key in groups that the watch cuts keeps the groups in front of the cut (left)

`"text":"… word word  G8CZ 4DS3 KS2T…"`: twelve of a key's sixteen letters, where a later line tells of it. So do a frame of a WebSocket, an event stream's and a long line of the console, at each of three cuts, in `watch.ndjson` in the test's folder. A key as the test has it, cut there, is masked. The cause: `beginningOf` in `src/template/masking.ts` asks how the value itself begins.

Tried: from the start of a word on, four letters and digits with a digit among them that begin a long value count too, unless they stand as the value itself is written. 15 lines, and all twelve are clean.

### 6. An attached file of 45 MB holds the run up for 20 to 40 s (new)

Two tests that attach one each:

| | Before | Now | With the mend |
| --- | --- | --- | --- |
| JSON in a `.har`, no secret known | 4.4 s | **45 s** | 4.5 s |
| the same, one secret known | 4.2 s, told | 83 s | 85 s |
| text in a `.dump`, one secret known | 4.6 s, told | 43 s | 56 s |

With a secret known that is the price of looking, which a `.json` and a `.log` paid before. The reporter looks in the runner's own process, so no test is given out meanwhile (told from the code). With none known there is nothing to look for: `#maskFile` in `src/records/reporter.ts` may ask first, as `#maskTraces` does (one line, tried). Most of the rest is one hash for each word (`Hmac` in `hashSecret`), also for one that came a thousand times. Asking each word once is my recommendation, not tried.

### 7. A file that nobody may write to stops the reporter (older for a text, new for the rest; urgent)

`info.attach('mine', { path: 'data/mine.env' })`, where the file is read-only, as a Perforce workspace has all of its files: Playwright's copy is read-only too, and the reporter writes the masked text into it. `EACCES`, exit 1, no record of the test, and the secret stays in the test's folder. Before the step so did a `.txt`; an `.env` passed, told. (Run as an ordinary user; the first user of a Linux machine may write anywhere.)

Tried: the copy is made writable first (`chmodSync`). For 1 and 7 alike I recommend that a file which cannot be masked costs its test that file, with a warning as `#maskTraces` gives one, and not its record.

### 8. A guard of the step is red by chance (new; step 5dh's kind)

`typedsecret.e2e.ts`, its third test, was red in 2 of 37 runs; the reason was kept of one. It looks for `4539148` in every file, and Chrome's performance trace holds a time such as `"ts":1154539148`. A longer piece (`45391488`) or the trace left out would mend it.

### 9. A password that is a word and a number covers the page's own words (new, for Dan's look)

The first call takes any secret of eight letters and digits with a digit in it. Many test passwords are a word and a number, and nobody typed one here:

| The test knows | The page says | The record and the pictures show |
| --- | --- | --- |
| `Summer2026!` | `Our Summer 2026 collection` | `Our ****** collection` |
| `Welcome1` | `Welcome, 1 new message` | `****** new message` |
| `Invoice42` | `Invoice 42 is due, invoice 421 is not` | `****** is due, ******1 is not` |

One of 288 texts loses words so with one such password known, 15 with twenty. With keys, cards and numbers none does. My recommendation: a secret that is a word and up to four digits is known in its own writing and in capitals alone, unless the test typed it, and a comma or a colon parts two groups nowhere, as it is in `GROUPS` already. Not tried.

### 10. A key that a page writes letter by letter by itself, in groups, is told as it grows (older)

`Typing S7MD 4SS2 XC` stands in the kept page, in the HTML report and in `watch.ndjson`, and in a session's replies. A page that writes `s7md4ss2xc` so is known by its beginnings (`followKnown` in `src/template/typed.ts`), one that parts it is not. Tried: the same asked of the text without what parts its groups, 5 lines: a test that knows its key first is clean then. Left are one that knows it last, and a session's reply while the page still writes, since how it begins in capitals is masked only once the whole was said.

### 11. Small points

- **The next word loses its first letters** (new): how a secret begins is followed into the word after it, so `tr4v quite` is `******uite`, and `Kv7 and more` is `******nd more`. Tried: a group counts only where a word ends after it, 4 lines.
- **A number written with a point** (`4929187655283071.0`, as Java and Python write one) stays in JSON (older). Tried, in the pattern.
- **A number of over sixteen digits** that a test holds is rounded, so of `4929187655283071123` the record says `4929187655283071000` (older).
- **A masked YAML file is no YAML any more** (older): `card: ******` is read as a name that nothing has. JSON gets quotes round it.
- **The file a test writes in its own folder and then attaches stays there as it was** (older): `test-results/…/shop.har`, whole, beside the masked copy Playwright made of it. It is masked only where a later try tells something new. Whoever keeps `test-results` of a run in CI keeps it. For review.
- **The guard of an address cut before it is masked sees no secret cut:** its address has 195 letters, and 200 are kept. With `masked(cutBy(betweenWords)(url, 200, 2000))` in `src/agent/cdpsession.ts` it passes; with a plain cut it fails for the `…` alone.
- **What no guard notices either,** each put back alone: an answer's `initiator` and `redirects` left unmasked; a frame of a socket masked and not heard; an attribute heard from thirty letters on; a way a page writes a secret kept past its test; and in the reporter a long film read whole, the kind of a file forgotten where it is masked again, the project's own file shown by its own place after a later test told of it, two gone files given one name, the diagnosis left as it is, the project's own file missing in the shards' report, and its place there told to the other reports.

## What was run

### (1)

Each guard of the line, alone, at both trees; its 28 put-backs; 20 of my own beside them, those that nothing noticed again at `c277b66f`. `typedsecret.e2e.ts` 37 times.

### (2)

- 23 kinds: `.har`, `.env`, `.sql`, `.toml`, `.yaml`, `.csv`, `.xml`, `.svg`, `.html`, `.log`, `.jsonl`, `.json`, `.json5`, `.ts`, `.js`, `.pem`, `.eml`, `.http`, `.ics`, `.webmanifest`, `.graphql`, JSON in a `.txt`, no ending; three secrets in them (a key, a card as a number, one of two words with `"`, `&` and `<`), with the reports `json`, `html` and `blob`. Every file left was searched, packed ones opened, and `blob` merged to HTML and JSON.
- `preserveOutput` as `always`, `failures-only` and `never` on 1.65; `always` on 1.50.1 and 1.66.1.
- Twelve files of odd bytes, on the tree before the step too. Texts of 1 to 64 MB by functions, of 3 and 8 MB in a run.
- Thirteen cards, each in one place, known first and last.

### (3)

- A page with 63 keys, each in one place or parted one way: console, errors, sockets, an event stream, addresses, headers, bodies, title, texts, attributes, cells, fields, frames of its own and of another site, a closed shadow root, a style, a second later, at each key; known first and last, and on a live session by some 20 calls. The same on the tree before the step.
- 14 keys cut after their first, second and third group, and out of sight.
- By chance: 300 made-up pages of 400 dates, phone numbers, amounts and times, and 288 texts of packages, with 1, 20 and 300 secrets of six kinds. Dates of birth are found in another writing of the same date (`1978-08-05` for `05.08.1978`), as they should be.

### (4)

- 40 tests of four lines on a page with a table of 60 rows, one in ten failing, with `json` and `html`: with 300 secrets twice on each tree, and with three of them shown in groups (61 and 68 s before, 67 and 70 s with the step). Of the step's own commit, `b14db350`.
- One page with 63 keys in groups at once: its test takes 5.1 s where it took 3.5.
- The masks alone on 48 MB of JSON and 36 MB of text, with 4 and 300 secrets.

### The mends

Tried together on `2873cd9d`: the type check and the unit tests of `template`, `records` and `watch` pass, but for the one of `textfile.test.ts` that asks for what finding 2 changes. On Chrome `filesecret`, `frames`, `typedsecret`, `writtensecret`, `feed`, `watch`, `reports`, `tracelog`, `tracesecret`, `cutsecret`, `namesecret` and `runnercut` passed with those of 1 to 5; those of 6 and 7 came after, and ran with this pass's own probes alone. The 40 tests with 300 secrets take 65 and 67 s with the mends, and 74 and 85 s with three shown in groups, so what 3 to 5 cost there wants a look. They are not on main.
