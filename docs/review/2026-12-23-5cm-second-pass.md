# Step 5cm: the second pass

Chat `pass-5dp-1223`, 2026-12-23. This chat built none of what it checks. It proves the line of step 5cm (words cut short as a window or a page is read) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `b1735ffd`, on Linux with Chrome 159, Node 22.24, two cores. The guards and the main case of findings 1 to 7 were run again at `2fe747c9` (steps 5cg, 6a.8's first part and 5cz in it) and stand. "Older" means that the tree before the step (`2e4d28d4^`) does the same, "new" that the step brought it. Each put-back was made alone in a scratch copy. The projects are this chat's own, the apps recorded windows. Nothing ran on Windows, a Mac or a Linux desktop.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the put-backs | hold: every file passes, on both trees, and each of the 17 put-backs the line names fails the file it names. Of 18 beside them, 12 go unnoticed (small points) |
| (2) every kind of thing with short words, with some 600 letters in front of the word asked and with some 5,000 | hold for what a line asks of a thing: some 7,900 answers on a page, a session, a recorded window, a window with its page grafted in, in frames and shadow roots, and in the past. None differs from that of short words. **What a line asks another way does: a guard on a signal (1), the page as data (2), an attribute (3), words that begin with `data:` (4)** |
| (3) what is kept and told | no known secret stands in a file: 18 places past letter 500, typed or saved as a secret later, in tests that pass and fail, and in an app's fields, names and labels. **An agent's reply holds a saved value whole, 320,000 letters of it (6)** |
| (4) what a frame costs | a page of long classes grows by the classes alone, a hidden field of 500 KB by nothing (the table at the end) |

What the step built is right but for finding 4, which is its own. The line can be struck once the findings are placed.

**Findings 1 and 2 are urgent** and were sent to the lead with 3 to 5 as they were found. **In 1 to 4 a test passes that should fail.**

Mends of 1 to 6 were tried together in a scratch copy, some 60 lines. What passes with them is at the end of the page.

## Findings, most important first

### 1. Urgent: a guard on a signal reads the first 500 letters of a field (older)

`Disk full` is a signal of the profile, and the page writes it after other words:

```ts
await pb('whenever the "disk-full" signal shows, fail the test with "the disk is full"', async () => { … });
```

| It stands at the end of | 20 letters | 1,200 letters | 60,000 letters |
| --- | --- | --- | --- |
| a Textarea, a Textbox, a Dropdown | fails, as it should | **passes** | **passes** |
| a paragraph, a Button, an editor, a prompt, what a style draws | fails | fails | fails |

The signals told after the run miss it in a field in the same way. A log in a read-only Textarea is such a field, and its last line is the one that matters.

The cause: `fieldWords` in `src/snapshot/shown.ts` takes `n.value`, which is the cut one, and `pageWords` is what a signal is asked of. Tried: `pageWords` hands it the whole value, a secret field's still as `******`. Every guard of the table fires then. The page kept of a failure is read from its file (`src/steps/failurecopy.ts`), so its words are cut still.

After the run a signal is also not told where it stands past letter 50,000 of a page (`MOST` in `src/records/screen.ts`), in a paragraph too. My recommendation: the scan reads all the words, and the row is cut after it.

### 2. Urgent: the page as data is cut, and a check passes over it (older)

| Line, over a Textarea of 600 letters that ends with `done` | |
| --- | --- |
| `ensure "{{page: elements[tag="textarea"].value}}" does not contain "done"` | **holds** |
| `save "{{page: elements[tag="textarea"].value}}" as "x"` | **saves the first 500 letters** |
| `{{page: $count(elements[$contains(name, "Pay")])}}`, over a Button that says it at letter 600 | **0** |

A value and an attribute are cut at 500 letters, the name of a Button or a Row at 200. `title`, `alt` and `href`, which the step made whole, are cut there again. Nothing says so.

The cause: `snapshotData` in `src/snapshot/asdata.ts`. Tried: it gives the whole value, name and attributes, a secret field's value as `******`. All twelve lines tried are right then.

### 3. An attribute past letter 500 is not read, and nothing says so (older; near a listed call)

The step's call says that a type, or a value read by `attribute:`, finds no more than 500 letters of an attribute that says no words. It does not say what a check does then (outside human mode, where an attribute is asked):

| Line | Up to 500 letters | Past them |
| --- | --- | --- |
| `ensure the "Export" Link's "href" attribute does not contain "Ada"`, where the address is `data:text/csv,…` | right | **holds** |
| the same of a `data-…` attribute, or a field's `name` | right | **holds** |
| `save the "Export" Link's "href" attribute as "file"` | right | **saves `data:…`** |
| `ensure no Failed Card exists`, a type found by `[data-state$="error"]` | right | **holds** |

Tried: the read holds what the markup cuts of an attribute, as it holds a value (`HeldRead`), and `attributeOf` in `src/steps/seen.ts` asks it. The first three are right then, and a frame is no larger.

For the last, my recommendation: an attribute that a selector in force asks by its value is kept whole. Until then `src/snapshot/framecss.ts` could refuse it where one is cut, as it refuses what a kept page does not hold.

### 4. Words that begin with `data:` are gone (new)

An attribute of more than 500 letters that begins with `data:` is written `data:…`, whatever it is. That is meant for a picture written as text, and it takes words too:

| `data: first …`, 800 letters, as | Before the step | Now |
| --- | --- | --- |
| the value of a Button, a picture's `alt`: `ensure no Button containing "first" exists` | fails, as it should | **holds** |
| the prompt of a Textbox: `the Textbox whose name starts with "data: first"` | is found | is not |

The same rule stands twice: `written` in `src/driver-browser/domsnap.ts` and `markup` in `src/watch/stood.ts`. Tried: it asks for an address first (`ADDRESS_ATTRIBUTE`). All are right then.

### 5. An agent that asks a stored page is told that nothing is there (older)

A table of 30 orders, `Overdue` in the 28th:

| | |
| --- | --- |
| `find 'the Table containing "Overdue"'` on the live page | the Table |
| `search.exact snap:s1-1 --q` and `snapshot.query`, the same words on the page as it was stored | **0 matches** |

So it is for a Row, a Cell, an Option and a Table whose word stands past letter 200, and for the texts a snapshot gives as data once it is read from its file. A Heading, a Link, a Button and a Text are found.

The cause: a page read from its file keeps 200 letters of each element's text (`cut` in `src/snapshot/snapshot.ts`). Tried: it keeps all. Every question is answered as on the live page then, but for what stands past letter 500 of a field, which the file does not hold. A stored page of 3,000 rows is read in the same time (325 ms, 350 before). For the field my recommendation is `cannot tell`, since the frame says that its value is cut.

### 6. What an agent is told of a long value (older; the size of a reply is new for an app)

- **A change past letter 500 of a field is "nothing changed":** the reply of the step that made it, `snap.diff` and `state.digest` all say so, for a log that grew too. Tried: the digest is of the whole value. The other two compare lines of the outline; my recommendation is that the line says how long a cut value is, and that one of the same length is told by its digest.
- **`save` and `log` answer with the whole value:** 320,000 letters for a Textarea of 320,000. In an app it was 500 before the step. Tried: the reply says 500 letters and how many there are, as a failed check does (616 letters then); the session keeps all of it.

### 7. A password box of an app reads as empty (older; beside the line)

Windows gives no value for one. With a password in it, `ensure the "Password" Textbox is ""`, `… is empty`, `… does not contain "x"` and `… is not "x"` all hold, `… is filled` fails, and `save` saves nothing. The step's call says that such a box holds nothing for a step; the answer should be that it cannot be told (`docs/principles.md`, "Never guess").

Tried half: a check and a save say `cannot tell`. `enter` reads the box as well and must not stop there, and the states `empty`, `blank` and `filled` need the same answer.

## Small points

- **Put-backs that no guard notices, twelve:** `id`, `for`, `part`, `src`, `title`, `label` or `placeholder` out of `WHOLE_ATTRIBUTE`; the rule for `data:` out of either reader; `n.text` or `n.name` out of an app's `wait`; and the values held for a window whose DevTools port does not answer (`#graft` in `src/driver-windows/driver.ts`). Three lines in `longwords.e2e.ts` (a Button named by its `title`, a Textbox by its prompt, a type found by an `id`), one more window in `windows.test.ts`, and the graft's test with a port nobody answers at would hold most of them.
- **In a page grafted into an app, what stands below the fold is never scrolled to** (older): `click the "Pay" Button` stops with `a person would first make the window 800x1028`. A page in a browser is scrolled. Tried on a recorded window alone.
- **`wait --text` in an app finds the items of a shut menu** (older), and asks for white space as it stands: `one two` is not found in a value of two lines.
- **A field whose name says it is a secret, filled by the page and read by no step** (older): its value stands in clear wherever else the page writes it. Since the step that is so past letter 500 of a class, a title or a label too, where the cut left it out.
- **A check of the past reaches less far back** on a page that draws long classes anew all the time: some two thirds by the sizes, 750 letters an element in place of 500 in the same 6 MB. Past that it says `cannot tell`, before the step and now.
- **A failed test's `aria.yaml` and `ax.json` hold a field's whole value** (older), but for a secret.

## What a read costs

| Page | A frame before the step | Now | A read |
| --- | --- | --- | --- |
| 6,000 elements with 750 letters of classes each | 3.66 MB (90 KB packed) | 5.57 MB (97 KB) | as before |
| the same with short classes | 0.70 MB | 0.70 MB | as before |
| three hidden fields of 500 KB | under 5 KB | the same | as before |
| 1,000 cards that are one link of 2,000 letters | 2.66 MB | 4.17 MB | as before |
| ten links with an address of 200 KB | under 10 KB | 2.00 MB (3 KB packed) | 19 ms, 9 before |
| 20 elements with a label of 100 KB | under 10 KB | 1.92 MB (5 KB packed) | 18 ms, 9 before |

The pages are made up; no page of a real site was read.

## What passes with the mends

The unit tests of `snapshot`, `agent`, `driver-browser`, `driver-windows`, `watch` and `records` and six files of `steps`: 492 of 494. One asks for the exact parts of a graft, which has one more; the other is the half of 7. On Chrome `longwords`, `past`, `cutsecret`, `livesession`, `triggers`, `keptframes` (`src/steps`) and `graft` (`src/driver-windows`) pass whole.
