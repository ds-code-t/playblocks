# Step 5cw: the second pass

Chat `pass-5dq-1223`, 2026-12-23. This chat built none of what it checks. It proves the line of step 5cw (a secret as an address, markup or quotes write it, in boxes nobody typed in, at the watch's cut, and in the shards' report) under "Second pass" in `docs/open-items.md`, by running the program as the line says, and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `d94c92b8` (steps 5cx, 5cp and 5ct in it), on Linux with the installed Chrome (159), Node 22.24, two cores. The main cases of findings 1 to 6 and 9 were run again at `dbe3b7bd` (steps 5cg, 5cz, 5cq and the first parts of 6a.8 and 6c-10 in it) and stand. "Older" means that the tree before the step (`47706bb8~1`) does the same: it was built and run beside it for the cuts, the patterns, the shards and the times, and is told from the code for the rest. **No finding is new with the step.** Each put-back was made alone in a scratch copy; the mends were tried together in another. Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the put-backs | the unit guards pass, and so do `reports`, `livesecret` and `runnercut`; every put-back of the line fails its guard, for its own reason. **`writtensecret.e2e.ts` is red on main while the machine is busy: 6 of 7 runs, and green in 2 of 2 with nothing beside it (finding 5)** |
| (2) every sign, by every writer | the reporter's mask holds, one writing in another three deep too. **The test's own does not know a pattern (finding 6), and neither knows a secret cut in its middle where it is written another way (finding 5)** |
| (2) in a run and on a session | nine secrets, known first and last, by some 50 acts a test: nothing is left of them in the record, the reports or a reply but by findings 4 to 6 |
| (3) time | holds: 60 tests take 92 and 96 s where they took 91 and 109 with four secrets, and 110 and 124 s where they took 117 and 120 with 300. A page of 5 MB takes the test 0.05 s and the reporter 3 to 5 s, 8.5 s with 300 secrets |
| (4) boxes nobody typed in | holds for fields of eleven kinds, those in a frame, in an open and a closed shadow root and with words beside them among them, in files, replies and pictures. **Not for fields in another order on the screen, nor for editable parts (finding 7)** |
| (4) numbers side by side | holds as the calls say |
| (5) the watch's cuts | names, values and texts in four languages say so where they are cut. **What came over a socket does not, and stands with the beginning of a secret (finding 1); a name in Japanese says so, and its secret stays (finding 9)** |
| (6) shards | holds on Playwright 1.50, 1.52, 1.65 and 1.66: each file is there, under a name without the secret, and a text without it. **But a text whose kind is not known as one is kept as it is (finding 2), and so is a secret that is a number (finding 3)** |

The step does what it says. **To fix first: 1 to 4, ordinary secrets left whole, or by how they begin, in the record and the reports.** Mends of all but one row of 7 were tried together, and leave nothing of these.

## Findings, most important first

### 1. What comes over a socket is cut at its 200th letter, in the middle of a word, and says nothing (older, urgent)

A page is told over a WebSocket, or by an event stream, what belongs to the person signed in. Where the secret stands across the 200th letter, how it begins stays:

```
{"kind":"ws","sub":"received","text":"… as it stands now Zebru qvi","bytes":313}
```

| Where | What stays |
| --- | --- |
| `watch.ndjson` in the test's folder, a session's file, and the reply of `watch` | all of it up to the cut: `Zebru qvilt 48` of `Zebru qvilt 48 mqrbza` |
| the record's copy and `library.db` | the word that was cut: `Größelfin` |

A secret known from the first line on stays too, since the frame is cut before it is masked, and no mask knows of the cut. The cause: `String(f.payload).slice(0, this.#frameBytes)` in `src/watch/watch.ts`. An event stream's is masked first, so there only a secret that a later line tells of stays. `cdpRow` in `src/agent/cdpsession.ts` cuts an address the same way, for `cdp.subscribe`.

Tried: a frame is masked and then cut as the page's other texts are, between two words with `…` after it (`cutBy(betweenWords)`). Then nothing is left. Both guards of `src/watch/frames.e2e.ts` ask for the middle of a word (`abcdefghij` of the alphabet), and would have to say `…` for a long first word, as everywhere else.

### 2. A file a test attaches is masked only where its kind says that it is a text (older, urgent)

`info.attach('traffic', { path: 'shop.har' })` with a key in it: the record's copy, `library.db`, Playwright's HTML report and the shards' one hold the key whole. Playwright calls these no text, and so does the reporter (`TEXT_FILE` in `src/records/reporter.ts`):

| Attached | Called |
| --- | --- |
| `.har`, `.env`, `.ndjson`, `.properties`, `.url`, and a file with no ending | `application/octet-stream` |
| `.sql`, `.toml`, `.sh`, `.pem`, `.eml` | a kind of its own |
| `.ts` | `video/mp2t` |
| a text given as `application/yaml`, `application/javascript` or `application/x-www-form-urlencoded` | as it says |

`.log`, `.yaml`, `.ini`, `.js`, `.md`, `.csv`, `.svg` and `.html` are masked. Of a file called JSON only what stands in double quotes is (`maskedJson` in `src/records/masked.ts`), so one that is none (`{ card: '…' }`) is kept as it is.

Tried: a file is a text where its bytes are one (`isUtf8`, and no zero in it), whatever it is called, and JSON that cannot be read is masked as a text. Then each of these is clean, in the shards' report too, and a picture stays as it is. A secret in bytes that are no text stays, which is right: they cannot be changed.

### 3. A secret that is a number stays where it is written as one (older, urgent)

A card's number is kept secret, and an order holds it as a number: `{"card":4929187655283071,"n":2}`.

| | Known first | Known by a later line |
| --- | --- | --- |
| attached JSON: the record's copy, `library.db`, the HTML report | whole | whole |
| `record.json`, `log.jsonl` and the events file, of a `save` and of `{{order.card}}` | masked | whole |

The reporter leaves every number (`maskedRecord`, `maskedJson` in `src/records/masked.ts`), since a secret of a few digits is in many a time and a size.

Tried: a number of eight digits or more that is a secret as a whole is masked. Then nothing is left, and the record's own numbers stay.

### 4. The address a request was started from is told as it is (older, urgent)

```
{"kind":"net","sub":"finished","id":4,…,"initiator":"https://shop.test/moved?q=Yqzkxjh+Wkzqjxv+Pzxqkjf:1","stack":["(anonymous) https://shop.test/moved?q=******:1"]}
```

Any page whose own address holds a secret (a search, a token in a link) and that asks its server for something writes it so, whole, known first or last. It stands in `watch.ndjson` in the test's folder and in a session's file; the record's copy and the reply of `net.get` are masked. `initiator` is not one of the fields that hold a page's words (`WORDS` in `src/watch/watch.ts`).

Tried: it is one of them. Then nothing is left. A guard would ask that each field of a row is, by its name, one of the page's words or one of PlayBlocks' own.

### 5. A secret that is cut in its middle is not known where it is written another way (older), and a guard of the step is red by it

A page shows JSON, or its own markup, and the text is cut inside the secret:

| Secret | What stays | Who cut |
| --- | --- | --- |
| two lines, `Vqltzarn` and `xumbrmwq 31` | `{"key":"Vqltzarn\nxumbrmwq…` | the watch |
| `Zvqkxjw%41Kwzqhxp&lt;9` | `Zvqkxjw%41Kwzqhxp&amp;…` | the watch |
| `"Jqxwzvk'&<Hzkqpfj>\` | `&quot;Jqxwzvk'…` | the watch |
| `Fjordkelp & Vexquill99 zorbat` | `****** &amp; Vexq…</p>`, by functions alone | Playwright; the reporter leaves it |

`maskCut` in `src/template/masking.ts` reads what stands in front of a cut as it is, as an address and as a form's, and not as JSON or markup writes it. So the first test of `writtensecret.e2e.ts` fails with the first row, in `where` of a page's change, whenever the page comes in two parts, which a busy machine makes it do. The rows stand in the test's folder and on a session; of the second one `library.db` and the record's copy hold it too.

Tried: `maskCut` reads the text back with `readings`, as the reporter does a whole text, a sign that was itself cut in two (`&quo`, `%5`) left out. Then all four go, the two functions that read an address and a form's go with them, and the guard passed beside other work (once).

### 6. The test's own mask does not know a secret in a pattern (older)

A pattern writes a `\` in front of a sign, and a message tells it so: `/Qzhfjwk \$Vxkpdgb\^ \(Wqjzxhv\)/`. The reporter reads it back. The test's own mask knows a `\` in front of a quote, a slash and another `\` alone (`letter` in `src/template/written.ts`), so on a live session a secret with one of ``. * + ? ^ $ { } ( ) | [ ]`` in it stays whole in the replies of `step` (what the page threw), `find`, `eval`, `snap`, `watch`, `ax.query` and `cdp`, and in the files they write. In a test the reporter masks what it copies, so the record and the reports are clean.

One more of the kind: a `\` in JSON three deep is eight of them, and the test's mask knows four. The reporter leaves a kept page to the test, so there the secret stands in `frames/….json.gz` and in the HTML report's copy.

Tried: any sign may have up to four `\` in front of it, and a `\` may be eight. Then both are clean.

### 7. A key nobody typed is told where it stands in no field, or in fields in another order (older)

The test knows `tr4v-q9zk-2mw7`, and the page shows it to the person it was made for:

| How it stands | |
| --- | --- |
| fields: plain, read-only, disabled, areas, drop-downs, passwords, one letter each, groups of three, `LIC-TR4V` and `2MW7 (new)`, in a frame, in an open or a closed shadow root | masked, and covered in each picture |
| editable parts (`contenteditable`), cells, `<output>`s or `<span>`s, a group in each; `TR4V-Q9ZK-2MW7` in capitals, or `tr4v q9zk 2mw7`, as a text | told |
| fields that a style shows from the right to the left (`flex-direction: row-reverse`) | told |

They stand in the record, the reports, the pictures and a session's replies. The step's call says boxes, so this is what is left beside it. A key the test **typed** is known by its letters in any text (`pageSays` in `src/template/typed.ts` asks the typed ones alone).

Tried: `pageSays` asks every known secret of eight letters or more with a digit in it. Then the second row is clean in files and replies. For the third my recommendation is to read the fields once more in the order they stand on the screen. Not tried.

### 8. The name of a file Playwright did not keep still says the secret (older)

With `preserveOutput` as `failures-only` or `never` a passed test's files are gone when the reports are written, and a secret that only a later line tells of stays in what the `json` reporter says of each: `…/attachments/text-of-Hzqkjx-Wqzvkp-77-51319e7c….txt`. `#renameCopies` in `src/records/reporter.ts` gives a new name only to a file that is there. Tried: it names those that are gone too. That such files are not in the shards' report is Playwright's own way: it is so without PlayBlocks.

### 9. In a language that writes no spaces, a name the watch cuts keeps how a secret begins (older)

`button "…私たちは今朝青い鳥の秘密の鍵四十…"`: ten of the twelve letters of the secret, in `where` and `target` of the watch's rows and in the record's `log.jsonl`. Chinese and Thai do the same, by functions. The cut may stand between any two letters there (`betweenWords`), and the mask wants a word's end in front of the `…` (`cutsIn`), but past the 200th letter, where any beginning is masked. Tried: where the letter in front of the `…` is no plain one, any beginning is too. Then nothing is left.

### 10. Small points

- **A run of byte order marks makes the test's mask stand still** (older): `\s` takes U+FEFF, and what nobody sees does too, so in `PARTED_SPACE` both do. A text with the first word of a secret, 32 of them in a row, and the secret itself in markup elsewhere takes 17 s, and three times that for each two more. One of the two has to leave it out.
- **A secret that ends with `'` takes the quote after it along** in the reporter's mask: `getByText('******)`, read back as YAML's `''`.
- **An address turns a `\` in its path into a `/`:** `CORP\Wyzgrel66` is told as `CORP/Wyzgrel66`.
- **A form of a page in an old charset** writes `ü` as `%FC`: a secret with such a letter stays in the page's address, in `deep.jsonl` and the events file.
- **`RegExp.escape` and `CSS.escape`,** which Chrome has, write a letter as `\x46` and a space as `\ `: a secret stays in what `eval` gives of them, and the first in the reporter too.
- **A message in colours that another check compares** holds the colours as text (`\x1b[7m`), and a secret they part stays in pieces.
- **`x` in front of a key of two lines** that `expect` compares with the key itself: `- xVqzjxkw` stays, since the key's second line is told once for both.
- **For review: a PIN of four digits is found by chance** on 1.6 of 100 pages of 400 numbers, 0.5 before the step, since a group may now begin and end inside a field (`48` and `8/8` for `4888`). A group of three digits or more is masked in the whole test then on 0.2 of 100. Four boxes that hold `1 2 3 4` are covered beside the PIN `1234`, as the call says.
- **`unwritten` in `src/steps/frames.ts` is a second list of what markup writes.** It is right for the markup a browser gives.
- **What none of the line's unit guards notices,** each put back alone: `\u00a0`, `\u200c`, `\u200d`, `\u2060` and `'` out of `NAMES`; a `/` without a `\` in front of it; no `\u0020` and no `%C2%A0` as white space; no YAML `''` where a text is read back; the runner's own notes masked (a secret `skip`); a group of boxes masked past its test, or one of two letters masked by itself; and a text of two lines unmasked but for the one without its line break.

## What was run

### (1)

Every guard of the line, each alone; the 37 put-backs of the line, each name in `HELD` one of them, and 35 of my own beside them. `writtensecret.e2e.ts` nine times on main.

### (2)

- By functions: 4,403 secrets (each of 37 signs in the middle, at both ends and round two words, every two of them, 1,500 of three, and `%41`, `&lt;`, `\n`, `&amp;`, `''` and the like as they are) by 38 writers, among them `URL`, `URLSearchParams`, `JSON.stringify` once to three times, `util.inspect`, a pattern, a locator, and markup as React, Vue and a serializer write it; and 47,304 texts written in chains of two and three. Ten secrets by eleven writers, cut at every length, as PlayBlocks and as Playwright cut.
- On Chrome: nine secrets, known first and last, 18 tests, each with a form, a redirect with the address in an address, the history, cookies, the console, a page's error, a request and its answer, a frame's `srcdoc`, React's and Vue's markup from a server, eleven locators with several matches, patterns, the runner's own comparisons, eleven lines of PlayBlocks', eight things attached, prints and notes, with the reports `list`, `json`, `junit` and `html`. Every file was searched for any four letters of a word of a secret, packed ones opened. Left out: Playwright's trace (step 5dm).
- On a session: the same nine, 49 calls each, their replies and the files left.

### (3)

A hundred tests took over three minutes here, so 60, of four lines each on a page with a table of 60 rows, one in ten failing, with the reports `json` and `html`, twice for each tree and number of secrets, in turns. The masks alone on 5 MB of markup, JSON, a page's code and base64.

### (4)

Sixteen keys, each in its own way on one page, in red: a test that knows them first and one that knows them last, and a session. Every file and reply was searched, each picture was searched for red, and one looked at. Pages of 400 numbers, dates, times, amounts and phone numbers beside secrets of four to eight digits: 3,000 for each length by functions, one page on Chrome. An app's window was not run: `windowHolds` in `src/steps/given.ts` is read alone.

### (5)

Buttons, texts and fields whose secret begins 4, 9 and 14 letters in front of the 60th and the 200th letter, in English, German, Japanese and JSON; the same over a WebSocket and an event stream. That a check of the past and the signals do not read the cut text is told from the code (`src/steps/tense.ts` asks the page as it stood), and `feed.e2e.ts` and `watch.e2e.ts` pass on the tree with the mends; no signal was run by itself.

### (6)

Two shards of seven tests each: files of 24 kinds by path and seven things by name, one file three times under three names, in a step too, names with the secret, steps and tests skipped with a reason, a retry. `preserveOutput` as `always`, `failures-only` and `never` on 1.65, `always` on 1.50.1, 1.52.0 and 1.66.1 (seven kinds there), merged to HTML, JSON and JUnit, and each file read in what was merged.

### The mends

Tried together on `d94c92b8`: the type check and the unit tests of `template`, `records`, `watch` and `registry` pass. With those of 1, 2, 4 to 6, 8 and 9, on Chrome, `writtensecret`, `reports`, `livesecret`, `runnercut` (in the time it took), `feed`, `watch`, `saidagain`, `cutsecret` and `namesecret` pass, and `frames` fails as finding 1 says. Those of 3 and 7 came after, and ran with this pass's own probes and the unit tests alone. They are not on main.
