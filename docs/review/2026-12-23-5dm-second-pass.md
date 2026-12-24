# Step 5dm: the second pass

Chat `pass-5ev-1223`, 2026-12-23. This chat built none of what it checks. It proves the line of step 5dm (secrets in Playwright's own trace) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page.

The tree under test is main at `b275f9ef0` on Linux with the installed Chrome, Node 22.24, two cores, with Playwright 1.50.0 and 1.66.1, the newest. The guards and findings 1 to 6 were run again at `e942ed11c` (5ed, 6c-12 and 5dn in it) and stand as they are written here. Before the step a trace held every secret, so what is left in one is "left"; "new" is what the step does to a trace that it should not, and "older" that the record has it too, from before the step. Each put-back was made alone in a scratch copy; the mends were tried together in another. Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the put-backs | hold: each of the 21 put-backs fails its guard. Of 33 of my own, 20 that change what is masked are noticed by none (small points) |
| (2) secrets of every kind, by every way, known first, last and by another test | 67 ways by 7 kinds, 469 traces on each of the two versions, alike on both (1.50 keeps no frame of bytes and no answer a route gives): **42 ways leave nothing, neither a word nor a picture**: typed, pasted and read back, in frames of another site and open shadow roots, over sockets and event streams, in dialogs, cookies, uploads, workers, titles, addresses and answers in nine kinds of file. Every report's copy is the masked one. In each trace mode, with retries, a time limit, a stopped worker, Ctrl-C and two shards, no trace of the run holds a secret as it is. **Not clean: a picture drawn just after the page let the secret go (finding 1), a key the page writes its own way (3), a request's login (4), and 5 to 8** |
| (3) each trace opens in the viewer | holds: 67 masked traces beside the same ones unmasked have the same actions, requests, console, errors, sources and attachments, and pages, styles, frames and pictures whose address holds a secret still draw. **But a test that has no secret loses words and pictures to another's (finding 2)** |
| (4) what a trace of a real application costs | 86 MB packed (300 presses, 840 pictures, 9 MB of rows, 7,200 elements): 2.2 s the first time, 1.2 s each time after, 330 MB of memory; with 300 secrets 2.7 s and 1.3 s. The number of secrets hardly counts |

The line cannot be struck yet. **To fix first: 1 to 4.** Mends of 1 to 4 and 6, and of the long line in the small points, were tried together, some 75 lines in `src/records` (`tracemask.ts`, `told.ts`, `events.ts`, `reporter.ts`). With them the labs below find none of these, and the large trace takes a fifth longer the first time. Three tests of `tracemask.test.ts` then count one picture fewer, since theirs is drawn 10 ms after the page.

## Findings, most important first

### 1. A picture drawn just after the page let a secret go shows it (left, urgent)

```
await page.keyboard.type(KEY);            the field shows it
await page.keyboard.press('Tab');
await page.evaluate(save);                the page empties the field
```

12 of 30 such traces, and 7 of 30 of a key that the page shows and hides, have a picture with the whole key in sight. `page.click` on the Save button takes long enough: 0 of 30. PlayBlocks' own lines: 0 of 128.

The cause: the page's drawing comes 3 to 22 ms after the page itself (21 pictures measured). `shownTimes` in `src/records/tracemask.ts` ends the time at the next page Playwright kept, to the millisecond. It has a margin for this (`LATE`, 50 ms), and gives it only to the beginning of what PlayBlocks saw.

Tried: the same margin at the end of all three kinds of time (three words). 0 of 60 then.

### 2. How one test's secret begins is masked in every test after it (new in a trace, older in the record; urgent)

A page that repeats what is typed makes PlayBlocks mask how that secret begins, from its third letter on. The reporter keeps those beginnings for the whole run, as values, wherever they stand in a word.

**Another key's rest stays in clear.** Keys of one service begin alike:

```
test 1   enter {{$mask(k)}} into the "Key" Textbox       sec_live_Kx9QzTr4, and the page says "You typed …"
test 2   await page.fill('#key', other)                  sec_live_Wm5RvHj7
test 3   save {{other}} kept secret as "key"
```

In test 2 stands `******Wm5RvHj7`, all of the key that is secret: in ten places and more of its trace, and in its `record.json`, `log.jsonl`, `watch.ndjson` and what the HTML report copies of them. As test 2 ended its first letters were masked, so as the run ended the value was found nowhere. The same without a beginning, where a key holds a secret known before it (`Blue7731`, then `Blue7731-Kx9QzTr4`): `******-Kx9QzTr4`. It came up by itself too: two cards of the lab stood as `466310326087******6`.

**A test with no secret loses words and pictures.** After test 1, a shop's page in the next test:

| In its trace | |
| --- | --- |
| its page, log and styles | `Next ******tion`, `btn-******ondary`, 18 places |
| its requests | `Upgrade-In******ure-Requests`, `******-ch-ua` |
| its pictures | 4 of 5 grey |
| its record and every report | `click the "Next ******tion" Button` |

The cause: `#learn` in `src/records/reporter.ts` puts what `onBeginnings` tells (`src/records/events.ts`) with the values of the run. The page's own words are asked for on the page where it was typed, and on no other.

Tried: the beginnings are kept by the test that told them and masked in what is that test's (some 20 lines). Then the shop's trace is whole, no picture is grey, and test 2 holds nothing of its key. The other half, a key that holds a secret known before it, is not mended by this. My recommendation for it: a call for Dan to know of, since the reporter would have to keep what it took out.

### 3. A card in groups, a key in capitals, one letter in each box: known by value alone (left, urgent)

A page that says a key its own way, what the trace holds of it, by who told that it is a secret:

| The page shows | Told before | Told at the test's end | Told by a later test |
| --- | --- | --- | --- |
| `4168 2350 6383 6792`, or a key in capitals, in a text | clean | **in clear** | **in clear** |
| the same in the field it was typed into | clean | clean | **in clear, in sight in its pictures** |
| a soft hyphen or a zero-width space between its letters | clean | **in clear, in sight** | **in clear, in sight** |
| one digit, or a third of it, in each `<div>` or cell of a row | **in clear, in sight** | **in clear, in sight** | **in clear, in sight** |

"Clean" holds where the page stays open some hundred milliseconds. Where the test ends with that line, the first two stand in clear in the trace, and the record masks them. A code that the page shows in six boxes is covered in PlayBlocks' own picture and in sight in the trace's, though a line told of it first. The first two stand in the record too where they were told last.

The cause: 5eh's rule (a value of eight letters and digits or more, one a digit, is known by them alone: `knownApart`) is asked by the test's worker, of what it hears of a page while the page is there. The reporter is told the letters of each value (`ToldValues.letters`) and asks them of fields alone (`acrossFields`), never of a text or of texts beside each other.

Tried: the worker tells the letters of those known by them alone, and `stretchesIn` looks for them in a text's letters and digits; and elements beside each other that hold one short text each are asked as fields are (some 45 lines). Then every place of the table is clean for a card and a key, whoever told and whenever, and so is the record, but for the watch's list of the cells that changed (`where`), which has each part by itself. A comma or any other sign still parts two words. A code of fewer than eight digits in groups (`123 456`) stays, by 5eh's call.

### 4. A login that a request sends stands in the trace, the record and the log (left, older, urgent)

```
await request.get(url, { headers: { authorization: `Basic ${btoa('me:' + KEY)}` } });
```

Playwright logs each header of a request of its own: `  authorization: Basic bWU6Q0dm…`, which anyone reads back. The header itself is masked, in the row beside it. A request that fails has the same line in its error, so in `record.json` and `log.jsonl` too.

The cause: `words` of `Said` in `src/records/tracemask.ts` knows `Basic` only at the start of a text, and the masks of the record do not know it at all.

Tried: wherever it stands in a text (six lines, the trace alone). My recommendation: it moves to where every text is masked (`readings` in `src/template/written.ts`).

### 5. What PlayBlocks alone sees is grey for a moment only (left)

- **A closed shadow root.** Playwright's page does not have what is in it. PlayBlocks reads it, says so in each page it keeps, and covers it in its own pictures. The trace takes each as a moment, grey up to Playwright's next page, and then shows the key again: 22 pictures of four tests.
- **`snapshots: false`** (or `{ dom: false, screen: true }`), which leaves no page in the trace: in a context the test opened itself, which nobody watches, 1 and 11 pictures show what the page says. The test's own `page` is watched, and its pictures are clean.
- **A canvas** is in sight in both, by an older call.

My recommendation, not tried: a secret that PlayBlocks saw, where the trace's page of that moment has none, lasts until the next page PlayBlocks kept without it; and with no page and nobody watching, the pictures of such a context are grey once the test has a secret.

### 6. A trace attached as bytes is not looked into (left)

`info.attach('trace', { body: readFileSync(path), contentType: 'application/zip' })`: the record's copy and the one in the HTML report hold everything in clear. The guide says that a trace a test writes and attaches itself is masked.

The cause: `#maskTraces` in `src/records/reporter.ts` takes what has a path that ends in `.zip`.

Tried: a body that begins as a zip does is masked by way of the record's copy (six lines). Then both are clean.

### 7. A code that the test itself types box by box, or key by key (left)

```
for (let i = 0; i < 6; i++) await boxes.nth(i).fill(code[i]);
```

The usual way in a plain test. Six rows say `Fill "0"`, `Fill "8"` and so on, six pages have one digit each, and five pictures show the first one to five digits of the six. Only the last page, with all of them there, is masked. The same with `page.keyboard.press` for each letter; every report has the titles too. A code that a PlayBlocks line types is clean.

My recommendation, not tried: values given one after the other, of a letter or two each, are asked as fields in a row are. Where they hold a secret together, their calls, what the fields held meanwhile and the pictures from the first to the last lose it. Otherwise the guide says to type a code by a line.

### 8. What is written in base64 stays (left, older)

A frame of bytes over a socket, `route.fulfill({ body: Buffer })`, an address `data:…;base64,…`, a picture given so, and a login token that holds the value. The record has the last two as well.

My recommendation: what says of itself that it is base64 is read back (`isBase64`, a socket's frame of bytes, `;base64,`, `Basic`, the parts of a `Bearer` token), and nothing else is.

## Small points

- **A line of over 20,000 letters** with a value in pieces (`LINE`), as a log or a JSON that a page colours in spans in one `<pre>`: in clear, six of seven kinds. Tried with 2,000,000: found, and the large trace costs the same.
- **A run that is ended by force** (SIGTERM, as a cancelled job in CI, or SIGKILL) leaves `trace.zip`, `error-context.md` and `.playwright-artifacts-0` as Playwright wrote them. Ctrl-C is clean. The guide could say so, since many a CI keeps `test-results` whatever happened.
- **Beside the trace:** a test whose worker stops (`process.exit`) leaves its secret in clear in `watch.ndjson` of its own output folder, though it was told in that test.
- **A text printed in two writes** in the middle of a secret (`process.stdout.write`) keeps both halves; a style that writes a sign of it as a number (`\22 `) keeps it whole; a file attached as bytes that is six digits and nothing else is read as a JSON number, and stays by 5eh's call.
- **An answer with a zero byte in it** (gRPC, a packed table) is no text, so what it says stays: the same as in an attached file.
- **Guards.** Noticed by none in `tracemask.test.ts`: that a page's or a frame's name stays (`GUID`), that a call's `stack` is left alone, a `content: attr(…)` in a page's own `<style>`, `SHOWN`, `SHEET` and `BUTTON` in what an attribute shows, that a `<title>` shows in no picture, that a `<style>` and what a page goes by lose whole values alone (`NAMING`), the title below Playwright 1.52 (`apiName`), `frameSwapWallTime`, rows of the kind `screenshot`, what a file was attached as, that an attached file is never taken for a clean one, a code's boxes as what a page holds, whose page a picture is, and that a page's frames count together. In the reporter, and by `tracesecret.e2e.ts` neither: that a trace is masked as its test ends (the run's end does all but the last ones), that the reports show the record's copy of a trace of the project's own, and `#seenAt`.

## What was run

- The three unit files and the browser file of the line; the 21 put-backs it names, and 33 of my own, each alone.
- 67 ways for a page or a test to have a secret (typed, pasted, shown, in pieces, in frames, sent, answered, logged, thrown, attached, printed) by seven kinds of value (letters, signs, three words, a card, a code, two lines, accents), known first, last or told by a later test: 469 traces on Playwright 1.66 and as many on 1.50, each file of each unpacked and searched for any four letters of its secret (five of a code, six of a card), as they are and read back from JSON, an address, markup and base64, and in the words and fields of each page put together. The same with nothing told: all but one of the 67 ways then show it.
- Every picture of those traces, 5,000 in all, asked for the colour that the pages draw a secret on.
- 48 flows of PlayBlocks lines and 72 traces of a page left open after it said a secret its own way, told at three times, their traces beside their records, and the record's own pictures beside the trace's.
- 470 traces of a page that lets a key go, light and with 1,500 rows, one to four tests at once.
- `trace` as `on`, `retain-on-failure`, `on-first-retry`, `retain-on-first-failure` and `on-all-retries`, with `snapshots` off, with `aria` and `screen`, and with `screenshots` off; a failure, a time limit, a closed page, a stopped worker, each with a retry; two shards; the run ended by three signals.
- 67 pairs of traces in the viewer of 1.66, and 28 more whose pages load a style, a picture or a frame by an address with the secret in it.
