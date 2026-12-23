# Step 5cd: the second pass

Chat `pass-5da-1223`, 2026-12-23. This chat built none of what it checks. It proves the line of step 5cd (secrets in the shards' report and in what a test prints, a screen checked by how it looks, a paste, soft hyphens) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `f75ecdd7`, on Linux with the installed Chrome (159), Node 22.24, two cores. Findings 1 to 4, 6 and 7 were run again at `5c90218e` (steps 6c-5, 5bz, 6b-11, 5ck, 5cf, 6d-5 and 6c-7 in it) and stand. "New" means that the step brought it, "older" that the tree before the step (`210cf5e8`), built and run beside it, does the same, "left" that the step's own words reach it. Each put-back was made alone in a scratch copy; the mends were tried together in another. Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the 25 put-backs | the 11 files pass. 24 put-backs fail their guard, each for its own reason. **`rowsOn` without what controls show is noticed by none** (small points) |
| (2) three shards, seven kinds of key named last, on Playwright 1.50, 1.65 and 1.66 | what is told in rows is clean: titles, calls, caught errors, attached texts, notes and prints, in the zips and in what `merge-reports` makes of them as JSON, JUnit, HTML and lines. **Not clean: findings 1 and 4, and on 1.50 and 1.51 finding 2** |
| (2) pictures, videos and traces in the zips | each opens, on 1.50 and 1.65: 105 pictures, 63 videos, 63 traces with their rows |
| (2) a run with no secret | holds: the zip is the same to the byte, on all three; so it is with a secret that nothing says |
| (3) screens and Frozen Pages by `looks`, a secret in 18 places, known first, last and never, light and dark, at two scales; clips in 8 places | holds: the same page passes with the same secret and with another of its length, a change beside it is told in every place, one of colour alone too, and nothing of the key is in `screens/` |
| (4) `paste` beside a real one (the clipboard and Ctrl+V), in a test and on a session | holds in 19 libraries: ten texts each, 400 pastes, each as a person's leaves it. A secret pasted so is in no title and no file. **Not told: finding 6. Told where nobody pasted: finding 3** |
| (5) soft hyphens | holds in a page's checks and filters, and in an app's window (names and values): some 40 of the lines tried gave a wrong answer before the step. **Left in a list's options and in a Match: finding 8** |

The line cannot be struck yet. **To fix first: 1, a secret in clear that the step brought; then 2 and 3.** Mends of 1 to 4 and of half of 6 were tried together, and leave nothing of these.

## Findings, most important first

### 1. A text file attached under a name with a secret stands whole in the shards' report (new)

```
await info.attach('about ' + key, { path });      // the file says: it says Quokka-99-wombat-77
```

`blob-report/report.zip` holds `resources/<sum>.txt` with `it says Quokka-99-wombat-77`, and so does the HTML report merged from it. Known first or last alike, a `.json` file too, for all seven kinds of key. Before the step the file in the zip said `******`. A file under a plain name is masked, and so is every other report.

The cause: `#renameCopies` in `src/records/reporter.ts` copies the file to its new name first, and its text is masked afterwards, in that copy alone. The blob report reads the one under the old name.

Tried: the file is renamed as it is without that report, and is put back under its old name as `onEnd` begins, when it is masked. Then nothing is left, and `reports.e2e.ts` and the two tests of names in `shownsecret.e2e.ts` pass. The guard wants the key in such a file: the ones there say `a note`, `first` and `second`.

### 2. On Playwright 1.50 and 1.51 no test has a record once a secret is known (older)

```
Error in reporter TypeError: result.annotations is not iterable
    at PlayBlocksReporter.onTestEnd (…/records/reporter.js:625:61)
```

The run passes, and from the first secret on `playblocks-results/` has no folder of any test, with `launch.json` beside. What comes after that line is not done either: a text file a test attached stands whole in every report, and so does a note. `package.json` takes `@playwright/test` from 1.50 on. 1.52 is right.

The cause: Playwright tells of a result's annotations only since 1.52 (`#maskNotes([...test.annotations, ...result.annotations])`), and the types of the version here say that they are always there. The rows of the blob report differ below 1.52 too: a test's notes stand in `params.test` and what it attached in `params.result`, which `#maskRow` does not ask.

Tried: `?? []` there, and both places in `#maskRow` and `BlobRow`. Then all eight tests have their record on 1.50, and nothing is left. A unit test can hold it: a result with no `annotations`, a secret told.

### 3. `enter` with full access is told to the page as a paste (new)

With full access, a line that names no field, or takes it from `in the "Forbids" Textbox, …`:

| Line, where the focus is in a field that wants no paste | Before the step | Now |
| --- | --- | --- |
| `enter "abc"` | `Fabc` | **`F`: nothing goes in, and it passes** |
| `in the "Forbids" Textbox, enter "abc"` | `Fabc` | fails: the field took none of the text |

In a test and on a session. As a person (the default) both are right. The step's call says that `enter` types where a paste is not wanted.

The cause: `textIn` in `src/steps/input.ts` gives such a text as `how: 'paste'`, which was the word for a text put in at once and is now a paste.

Tried: it is given as `set`, and `giveGesture` puts a text in for `set` with no element too (three lines, tried on a page alone). `pasted.e2e.ts` passes; its guard wants this line.

### 4. Why a step was skipped stays in the shards' report where the secret was known before the test (left)

`step.skip(true, 'for ' + key)`: the rows of the blob report and the HTML merged from it say `later (skipped: for Quokka-99-wombat-77)`. It is so in the second test that uses a key, and in every later one; in the first the row is masked at the end.

The cause: a step's end is masked as it comes only where the step failed (`if (step.error) this.#maskStep(step)` in `onStepEnd`), and `#maskRow` passes over a test in which nothing new was told.

Tried: `if (step.error || step.annotations?.length)`. Then it is gone. The guard wants a second test after the one that names the key.

### 5. A first try that fails before the line that names the secret keeps it everywhere (older)

```
ensure the "Key" Cell contains "Quokka-99"
click the "Go" Button                                  ← fails on the first try, passes on the second
save the "Key" Cell kept secret as "key"
```

The test is flaky, and the first try's record holds the key: `record.json`, `log.jsonl`, `screen.jsonl`, its pages, the diagnosis, `error-context.md`, the JSON and HTML reports, and the files in the blob report. Its rows alone are clean, by the step. The same goes for what an earlier test said of a key that a later one names, in the JUnit report too. The guide says that such a value is masked in all the test kept before that line.

My recommendation: as the run ends, what was kept of the tries and tests before is masked once more by the secrets told since, as the rows are, and each try's pages with it. Where that is too much, the guide says that the tries before are not. Not tried.

### 6. Where a paste is not told to the page (left)

| Where the field stands | A person's paste | `paste` |
| --- | --- | --- |
| in a closed shadow root | the page takes it | the text goes in as it is, the page hears nothing |
| in a frame of another site inside a shadow root | the page takes it | the same |

So a code pasted into the first of six boxes there stands in the first alone. Before the step it was so everywhere.

The cause of the second: `tell` in `src/driver-browser/pasted.ts` asks whether the focus is in a frame before it goes down into the shadow roots, and tells the frame's own element. Tried: it asks once it is down. Then it is told. For the first, the field the step found is at hand, and the event could be given to it itself. Not tried.

And a page that asks what kind of input comes (`beforeinput` with `insertFromPaste`, to refuse a paste or to change it) hears `insertText`, so the text goes in where a person's would not.

### 7. A paste a page does not want fails where the field holds something, and passes where it is empty

`paste "abc" into the "Forbids" Textbox` with `F` in it fails after a second: `the field took none of the text: it still holds "F"`. With nothing in it, it passes. The step's call says that it passes, as a person's paste does nothing there. `tookIt` in `src/steps/input.ts` is older than the call. My recommendation: it fails in both, saying that the page wants no paste there, since `tookPaste` knows; a test that pasted and got nothing has not done what its line says. It is Dan's call to go over.

### 8. Soft hyphens that are still letters (left)

| Line, where the page or the value has `Super&shy;cali` | Gives |
| --- | --- |
| `select "Supercali option" from the "Pick" Dropdown`, `set` too | `the list has no option "Supercali option"`, a list of the browser's own. `ensure the "Pick" Dropdown has a "Supercali option" Option` holds |
| `ensure any "Supercali" Match in "{{x}}"`, `replace every "Supercali" Match in …`, `/Supercali\w+/ Match in …` | none is found, where `ensure "{{x}}" contains "Supercali"` holds |
| `get the first email in "{{x}}"`, `"{{x}}" number`, `"{{x}}" date`, with one inside | not read. From a page's text they are |
| `… text literally contains "Super&shy;cali"`, the sign in the line too | fails (new): the page's words have lost it, the line's have not |

The first is `DROPDOWN` in `src/driver-browser/gesture.ts`, which tidies names by a rule of its own.

### 9. Small points

- **A guard for `rowsOn` without what controls show:** the case of a button for each group has the groups in its texts as well. Buttons whose words a style draws (`.k0::after { content: "TR4V" }`) want it: with the put-back they stand in the style sheet, the kept page and `watch.ndjson`.
- **Nor does any guard notice:** a group of one or two letters masked by itself (`>= 3` in `pageSays`), and a failed result's errors left out in `#maskRow` (an earlier test that fails with the key in its error).
- **One group as the only attribute of each of several elements** (`alt="TR4V"` on three pictures, `title` on three buttons) stays in the kept page, and in `watch.ndjson`. The call takes several attributes of one element.
- **A file whose kind is not told as text is left as it is, in every report and the record** (older): a HAR attached by its path (`application/octet-stream`), a script attached as `application/javascript`. A HAR holds the headers and the replies of a run.
- **A key of another length moves what stands beside it,** so a screen by `looks` fails with it where the page does: a dialog that is as wide as its words, a field after its label, a tab, words in a narrow column. The structure is 100% alike, the picture 28 to 90%.
- **Several lines pasted into `contenteditable="plaintext-only"`** come in as a `<div>` each, where a person's come as line breaks, and a tab in an editable part as a plain one (older).

## What was run

- (1) Every guard of the line once, each alone. The 25 put-backs, and 14 beside them.
- (2) Nine tests for each key: plain, four words, digits first, two lines, letters with accents, signs outside the first plane, and slashes with `+` and `=`. Each names its key last, but for three that ask what an earlier test, a first try and a known key leave. With PlayBlocks', the JSON, JUnit, HTML and blob reporters, two workers and one retry; every file searched, packed ones opened. Left out: Playwright's traces and videos, which are the page itself, and the forms of a key that step 5cw has.
- (2) The first run with videos was void, since Playwright's recorder was not on this machine: the tests that open a page failed as they began. It was run again with the recorder's own build in a folder of the lab.
- (3) 97% alike was asked for. The secret stood in a cell, a heading, a button, a link, a field, a label, a title, a list item, an option, a text area, an alert, a dialog, a tab, a picture's name, a frame, large, twice, and over several lines.
- (4) CodeMirror 6, Quill, ProseMirror, Tiptap, Lexical (plain and rich), Slate, Draft.js, Ace, Monaco, Trix, TinyMCE, CKEditor 5, input-otp, react-otp-input, IMask, Inputmask, Cleave, react-number-format and Maska: a word, words with spaces at the ends, four lines, `\r\n`, a tab, markup, letters outside the first plane, an address, digits and 2,000 letters. TinyMCE in a frame of its own was not drawn here. Frames, sandboxed ones, frames in frames, of the site's own and of another, shadow roots in each other and a dialog, by a small page.
- (5) 135 lines in a test and on a session, before the step and after it; an app by its recorded windows.
- The mends of 1 to 4 and 6 together: `records.test.ts`, `told.test.ts`, `ondriver.test.ts`, the unit tests of the Windows driver, `reports.e2e.ts`, `pasted.e2e.ts` and the two tests of names of `shownsecret.e2e.ts` pass on Chrome.
