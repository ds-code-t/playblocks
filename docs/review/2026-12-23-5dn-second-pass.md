# Step 5dn: the second pass

Chat `pass-5fi-1223`, 2026-12-23. This chat built none of what it checks. It proves the line of step 5dn (a paste as a person gives it, and what else the pass of 5cd found) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `66068ff7f`, on Linux with the installed Chrome, Node 22.24, two cores. The main cases of findings 1 to 5 were run again at `641c3ce02` (steps 5fm, 5ft, 5fo, 5fk and 6d-9 in it) and stand. "New" means that the tree before the step (`f8ae60f09`) does not have it, "older" that it has it too, "left" that the step's own line or its calls ask for it and it is not so. Each put-back was made alone in a scratch copy; the mends were tried together in another.

A person's paste is the computer's clipboard and Ctrl+V, in a browser of its own, with the caret put in the same place first. "Alike" means the same text, the same value the page holds, the same after one more letter is typed, and the same after three times Ctrl+Z.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the put-backs | hold: all seven files pass, and each of the 14 put-backs the line names fails the file it names. Of 25 of my own, 17 go unnoticed (small points) |
| (2) beside a person's paste | **alike in 36 real libraries, some 870 pastes, but for one field of Ant Design (new, finding 1), one of PrimeReact (older, with it) and a last line's end in Summernote (small points)**; alike in what stands in every form field, 12 kinds by 24 texts by 3 places of the caret; alike in frames and shadow roots of both kinds, one inside another, but where one element of an editable text listens for itself (finding 3); undo takes it away everywhere. On pages of strict rules one of several lines is told once for each line and is slow (finding 5). A secret pasted in 14 ways, known first, pasted alone or told of late, is in no title and no file: 42 tests, 9,360 files, Playwright's traces unpacked |
| (3) pages that keep it out, take it late, hand it on, answer with a dialog, go elsewhere | what a page writes, shows or says in its own document within the second: right, in a test and on a session, dialogs too. **Not right where the page took the text elsewhere (new, finding 2), and where nothing there takes a text (left, finding 4)** |

The line cannot be struck yet. **To fix first: 1, a check that passes wrongly, and 2, a line that fails and says what is not so.** Mends of 1 to 5 were tried together: some 80 lines, all in `src/driver-browser/pasted.ts`.

## Findings, most important first

### 1. Urgent: React never hears of the paste as it comes, so a field that takes no letters takes them (new)

```jsx
<input value={v} onChange={(e) => set(e.target.value)}
  onBeforeInput={(e) => { if (!/^\d+$/.test(e.data)) e.preventDefault(); }} />
```

| `paste "abc" into the "Digits" Textbox, then ensure the "Digits" Textbox is "abc"` | |
| --- | --- |
| a person | the field stays empty |
| before the step | fails: `Textbox "Digits" is "", not "abc"` |
| now | **passes, with `abc` in the field** |

The other way round too: Ant Design's `InputNumber`, given `1,234.50`, shows `1,234.50` to a person and `1234.5` after the line. It goes by the same event to tell what a person writes from what the app sets.

The cause: a real paste gives four events, `paste`, `beforeinput`, `textInput` and `input`. The step tells of the first two and leaves the last to the browser, and Chrome gives no `textInput` for a text that a script puts in. React's `onBeforeInput` is that event.

Tried, some ten lines: a third event of PlayBlocks' own after `beforeinput`, `textInput` with the text in it (an empty one in rich text, as Chrome has it). A page that stops it keeps the paste out as with the other two. Chrome does nothing by itself with one that a script gives. Both fields are as a person has them then.

With it, older and one of the step's own calls ("the browser's own event, once, which does not say that it was pasted"): a real library goes by that word. PrimeReact's `InputOtp` leaves an input of the kind `insertFromPaste` to its paste handler. Told of typed text it takes it a second time, so `12345678` pasted over six boxes gives the app `12345678`, and `1234567` for a person. A plain code of six digits is right. Tried, some 15 lines: the browser's own `input` is held back in the isolated world, and one of PlayBlocks' own that says `insertFromPaste` is given in its place, once. All 77 pastes into the fields of five React kits are alike then. **For Dan's look**, since that event is then PlayBlocks' own and not the browser's, which `isTrusted` tells. My recommendation: take it; none of the libraries run again with it goes by that, and one goes by the word.

### 2. Urgent: a page that took the paste elsewhere fails the line, which says that nothing went in (new)

```ts
// The page: onpaste → preventDefault(), then location.href = '/find?q=…'; its server takes 1.5 s
await pb('paste "4006381" into the "Scan" Textbox');
// fails: the page keeps a paste out there: nothing of the text went in
```

Before the step each of these passed; now each fails with those words, in a test and on a session:

| What the page does with the paste | With the mend |
| --- | --- |
| goes to another page, whose server takes over a second | passes |
| opens another tab with it | passes |
| sends the text to its server, which answers after 1.5 s | passes |
| ticks a box or a choice | passes |
| writes it into a frame of its own | passes |
| shows it after 1.5 s, by a timer | fails |
| draws it on a canvas alone | fails |
| writes it into a closed shadow root beside the field | fails |
| keeps it for itself | fails |
| writes the very text that stood there | fails |

(Excalidraw, a real drawing board, passes: its toolbar changes with what is drawn.)

The cause: `paste` in `pasted.ts` compares the fields' values, the markup and the focus of the documents it can reach. What it does not see it takes for nothing, and says so as a fact; "never guess" in `docs/principles.md` asks otherwise.

Tried, some 15 lines:

- **What went out counts:** a request that leaves the page or holds the text, and a new tab, heard from outside while the page is waited for. Any request at all would let a page that asks its server every second pass.
- **A tick, and what stands in the page's own frames,** are compared too.

What is left cannot be told, so the words should say what is known. My recommendation, not tried: `the page took the paste itself, and nothing on it changed in a second`, with keeping it out as the possible cause.

### 3. An editable text's own paragraph or cell does not hear of the paste (older)

```html
<div contenteditable role="textbox">… <td onpaste="…take it…"> …</div>
```

A real paste is told to the element the caret stands in, and goes up from there. The step tells the editable text round it. So a cell that takes a paste its own way, or a paragraph that wants none, never hears of it: the plain text goes in and the line passes. 22 of 110 pastes in frames and shadow roots, all those of such a page. No library tried here listens so; pages with a sheet of their own do.

Tried, some five lines: the paste, and what comes before the text, are told to the element round the caret. All 110 are alike then.

### 4. Where nothing takes a text, the line passes with nothing in (left)

| Line | Now | With the mend |
| --- | --- | --- |
| `paste "abc" into the "Date" Textbox`, read only and empty | passes, empty | fails |
| `paste "abc"` with the focus on a button, a read-only field or nothing | passes | fails |
| the same where the page listens and does something with it | passes | passes |

The step's first call says that a line which did nothing has not done what it says, "whether the field held something or not". A read-only field that holds a text fails already.

The cause: `document.execCommand` says whether it put anything in, and nobody asks. Tried, some five lines: where it says no, the page has the same second to do something with it.

### 5. Several lines on a page with Trusted Types are told line by line, and long ones take very long (left)

| Lines into a text area | No rules | `require-trusted-types-for 'script'` | With the mend |
| --- | --- | --- | --- |
| 500 | 22 ms | 0.2 s | 14 ms |
| 1,500 | 20 ms | 2.1 s | 25 ms |
| 3,000 | 42 ms | **10.6 s** | 33 ms |
| 5,000 | 46 ms | **32 s** | 49 ms |

The page hears two inputs for each line, 6,000 for 3,000 lines, where a person's paste gives one. In a text that is `plaintext-only` or keeps its white space, an empty line between two becomes two. Before the step that was so on every page.

The cause: such a page is given the plain text by `insertText`, which Chrome does line by line, though a text area needs no markup of anybody's.

Tried, some ten lines: where the rules name no list of policies (`trusted-types …`), the isolated world makes one of its own, which the page hears nothing of, and the text goes in as everywhere else. With a list there is no such way: one input is told then (by the mend of 1), and the time stays. Whether a text area there is better written by `setRangeText`, at once and without undo, is **for Dan's look**. My recommendation: from some 500 lines on, yes.

## Small points

- **A text that ends with a line's end, pasted in the middle of rich text,** leaves an empty paragraph behind it: `<p>oa</p><p><br></p><p>ld</p>`, and `<p>oa</p><p>ld</p>` for a person. In white space that counts, one line more. `paste … into …` goes to the end, where nothing shows of it. Seen in Summernote, which leaves a paste to the browser.
- **Two lines in a cell of a table in rich text** run together (`oldab`), since a cell cloned for each line is no markup outside its table. A person's makes a cell inside the cell. A line break would do for `td` and `th`.
- **A page that filters what is in its field after the input** (`value.replace(/\D/g, '')`) lets a paste of letters pass where the field was empty, and fails it where it held something. `enter` does the same.
- **What it costs:** the page's fields and markup are read before each paste, also where nobody stops it. In a page of 2,000 rows a paste takes 27 ms (before the step 3 to 17), in one of 20,000 rows 211 ms (80). They could be read once the page has stopped it, but for what its handler has done by then. A measurement, no recommendation to change it.
- **A number's field that takes none of a text** tells its page of no input, where a person's paste tells of one; a date's tells of one to come, where a person's does not.
- **An alert that says why** (`No pasting`): the line fails rightly, and its message does not say what the dialog said.
- **A zero-width space** is left out of the names of controls and options, as the soft hyphen is, and stops a value from being found in a text: `the first email in …` finds none that has one in it. The calls speak of the soft hyphen alone.
- **An editor with no role of its own is no Textbox** (Quill's, TinyMCE's), so no line names it; a click on its words and `paste "…"` alone reaches it. Not of this step.
- **No guard of the step notices:** the focus elsewhere as something the page did; the documents round a frame, what is round a shadow root, and open roots below, as places it may write to; how a rich text is told (`data` for `dataTransfer`, or neither); a `beforeinput` told to a field that takes none; events that do not leave their shadow root; the break after a last line's end; lines parted by `\r\n`; rules that could not be asked; `default-src` as a rule of styles; an empty paste kept out; spaces at the ends, and three in a row; a page gone over its paste; a variant read by its own writings with a soft hyphen in it.

## What was run

- **(1)** The three unit files and the four browser files. The 14 put-backs of the line and 25 beside them, each run alone, on a build of its own where a test needs one.
- **(2)** 2,448 pastes and as many of a person's into 34 fields and rich texts, each by 24 texts (tabs, spaces, line ends of three kinds, markup, emoji, Hebrew, signs of no width), with the caret at the end, in the middle and over all of it. Quill, Tiptap, Lexical, Slate, Draft.js, CodeMirror 5 and 6, Trix, Editor.js, Monaco (both of its inputs), TinyMCE (both forms), CKEditor 5, Ace, Jodit, Summernote and Medium Editor, 30 pastes for each form of one. (Trix takes back by time, so once in 30 the three presses took back more of one paste than of the other, either way round.) IMask, Inputmask, Cleave, Cleave Zen, Maskito, AutoNumeric, react-number-format, react-otp-input and input-otp, 12 texts each. Tagify, Tom Select, Choices.js, React Select. Ant Design, React Aria, Mantine, PrimeReact and react-phone-number-input, 77 pastes. A sheet (Jspreadsheet) and a drawing board (Excalidraw). 96 whole lines in eight editors, in a test, on a session and with full access. 110 pastes in ten kinds of frames and shadow roots. Ten sets of security rules and none, by four fields by two texts, what each page is told of a broken rule beside what a person's paste breaks.
- **(3)** 51 made-up pages, each by a person, in a test and on a session, and 19 of them on the tree before. A live session of the command line: a dialog answered in the line, one left open, a secret.
- **The mends** of 1 to 5 together, on `641c3ce02`: the type check, Biome, and on Chrome, each alone, `pasted`, `runover`, `readback`, `fieldkinds`, `maskplaces`, `blanksfield`, `drawnaway`, `untold`, `typedplain` and `unfilledflag` pass; Quill, Tiptap, Lexical, Slate, Draft.js, Trix, CKEditor 5, TinyMCE, the masks and the kits again, all alike. They are not on main.
