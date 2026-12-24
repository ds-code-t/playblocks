# Step 5ed: the second pass

Chat `pass-5fe-1223`, 2026-12-23. This chat built none of what it checks. It proves the line of step 5ed (what stands past the first letters of a long value, asked another way) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `a62b06d00`, on Linux with Chrome 159, Node 22.24, two cores. The guards and the main case of findings 1 to 5 and 7 were run again at `004257833` (steps 5eg's second commit, 5ew, 5fm and 5ft in it) and stand. "Older" means that the tree before the step (`f32bce037^`) has it too, "new" that the step brought it, "left" that the step's own line asks for it and it is not so. Each put-back was made alone in a scratch copy; the mends were tried together in another. The apps are recorded windows. Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the put-backs | the guards pass, and every put-back the line names fails its guard, **but six**: `style`, `d`, `points`, `transform`, `srcset` and `viewbox` taken out of `WHOLE_ATTRIBUTE` are noticed by none (small points) |
| (2) lines over values, names and attributes of 20, 600 and 60,000 letters | **hold**: 3,390 answers on a page, a session and a window with its page grafted in, in the page itself, in frames of the same and of another site, in open and closed shadow roots. All are those of short words but 72, each a thing below the fold of a grafted window, which step 5ff has. A signal is told in 84 of 84 tests (14 places, by its guard and after the run). 7,200 random selectors give what Chrome gives |
| (3) the past, a stored page and a run's kept page | **not clean: two selectors pass over what is not held (finding 1), an XPath stops where the beginning tells (3), and a stored page says that no Text and no Element says the words (5)** |
| (4) no known secret in a file or a reply | 418 secrets in 11 places, past letter 500 and across it, told first, last and by a later test, in tests that pass and fail: 15,592 files. None whole that is this step's; **how a secret of several words begins stays in 14 tests (6)**. Some 40 replies to an agent and the session's own files hold none. One older leak beside the line, in Chrome's performance trace, went to the lead |
| (5) what a read costs and holds | as the step's call says (the table at the end), **but for a run over a log of megabytes in a field (7)** |

**Two of the findings stop or pass lines that did right before the step: 2 stops every loop over the fields of an app that has a password box, and 3 stops checks of the past. In 1 a check passes that should fail.** 1, 2 and 3 come first. The line can be struck once the findings are placed.

Mends of all seven were tried together in a scratch copy, some 70 lines in ten files. What passes with them is at the end of the page.

## Findings, most important first

### 1. A check of the past holds over a long word and over a picture (new, urgent)

```
[data-token^="eyJ"]            the token has some 3,500 letters and no space
img[src^="data:image/gif"]     a picture written as text
```

| The type found by it | Now | `ensure no … was visible in the last 60 seconds`, a moment after it went |
| --- | --- | --- |
| Signed Card, by the token | is there | **holds** |
| Gif, by the picture | is there | **holds** |

So it is on a page an agent asks as it was stored.

The cause of the first: a word of more than 2,000 letters is kept as `…` (`betweenWords`), and `toldBy` in `src/snapshot/css.ts` takes that sign for how the value begins. The cause of the second: the markup keeps `data:…` of any picture, and `Written.attribute` answers with it, by the step's call that no selector means such a picture. A type for an icon does mean one (`img[src^="data:image/svg"]`), and since the step the page of now finds it.

Tried: `…` alone is no beginning (one condition in `src/snapshot/written.ts`), and the markup keeps what kind of file it is, `data:image/gif…` (two lines in `attributeKept`). Then the first says that it cannot tell, and the second is answered. What asks the end of a picture still finds nothing, as the call says.

### 2. A loop over the fields of an app stops at its password box (new, urgent)

| Line, in a window with the fields Name, Note and Password | Before the step | Now |
| --- | --- | --- |
| `for every Textbox, click it` | clicks three | clicks two, then **`cannot tell the value of this textbox`** |
| `for every Textbox, enter "a" into it` | fills three | fills two, then stops |
| `click every Textbox` | clicks three | clicks three |

No line here asks what the box holds. The step's call says that a gesture into it goes on.

The cause: a loop makes a copy of each item for its pass (`copyOf` in `src/steps/seen.ts`), and that reads the text and the value. Tried: the copy leaves both out for such a box (three lines). All the loops above go through then.

### 3. The past stops for an XPath where the beginning tells (new)

One long `data:` link, or one long `data-state`, on a page:

| A type found by | In the past, as a selector | As an XPath |
| --- | --- | --- |
| the address `/orders` | answered | **`cannot tell the "href" attribute`** |
| an attribute that is there, or is not | answered | **stops** |
| how it begins, or a word near its start | answered | **stops** |
| how it ends | stops, as it should | stops, as it should |

Before the step each was answered, and rightly but for the last. The line asks that none which the beginning answers stops. It is the same for an agent on a stored page and on a run's kept page.

The cause: `src/snapshot/xpath.ts` asks `Written.attribute` for all of a cut value, and only a selector asks `toldBy` first. `//*[@*="…"]` errs the other way: it takes the beginning for the whole and finds nothing.

Tried: a cut attribute goes through the XPath as what it is, and `=`, `contains` and `starts-with` ask `toldBy` (some 40 lines). Of 2,400 random questions 1,309 stop, and then 648: 496 in forms that this reader hands to the package, and 152 where the beginning does not tell. None is wrong but for the end of a picture. The XPath 3 of the package still stops wherever it reads a value.

### 4. An agent is told that nothing changed (left, older)

A card that is one link, its price last. A press changes the price from `$19` to `$29`:

| Letters in front of the price | The step's reply, `snap.diff` and `state.digest` |
| --- | --- |
| 25 and 125 | the link changed |
| 300 and 750 | **`nothing changed`**, `no changes`, the same digest |

The step's call says that a change past what a line shows is a change, of a name too. A name is cut at 200 letters, though, and the two are compared cut (`changedPast` in `src/snapshot/outline.ts`, `shownDigest` in `src/agent/state.ts`). A paragraph is told, since its words stand right in it.

Tried: both ask `wholeName`, which the page as data has (two words each). All four are told then.

### 5. A stored page says that nothing is there, or stops for no reason (left)

A field of 617 letters that ends with `T9`, on the page as it is and as it was stored:

| Asked | As it is | Stored |
| --- | --- | --- |
| `the Textbox containing "T9"` | the field | cannot tell, as it should |
| `the Text containing "T9"`, `the Element containing "T9"` | the field | **none, or what is round it** |
| `the Textbox starting with "zz"` | none | **cannot tell**, though it begins `Start one more` |

Seen with `search.exact` on a run's failure page too: `0 matches for the Text containing "done"`.

The cause: `matchDescription` in `src/snapshot/query.ts` keeps note of a cut field only where the type holds a value of its own, and of any word that compares. Tried: also for a Text and for an Element with no type, and `starting with` is held against the beginning (six lines). Of 48 answers that differ with nothing said, 16 are left. They are older and come up with short words too: the text a page wrote into a text area or a list is said by what is round it once the page is stored.

### 6. How a secret of several words begins stays in a kept page (older)

A passphrase, `tulip432 river432 garden432`, stands across the 500th letter of a value or an attribute. A line that tells of it comes after the page was kept. In the frame then stands `… one more tulip432`, in 14 of 14 such tests where the test itself or a later one told last. Told first, nothing of it is there.

The cause: the markup cuts between two words and says nothing at the cut, where a log ends it with `…`, by which a mask knows that a secret may begin in front of it.

Tried: the markup ends what it cuts with `…` too (three lines, and it makes finding 1's first case fall out by itself). Of 14, 2 are left: a hidden field, which nothing else in the test shows, told of by a later test.

### 7. A run over a log of megabytes in a field (new cost)

Twenty presses on a page with a log in a text area, one worker, no secret:

| The log | Before the step | With it | At `004257833` |
| --- | --- | --- | --- |
| 2,000 letters | 7.8 s | 7.3 s | 8.6 s |
| 100,000 letters | 8.7 s | 8.8 s (at `a62b06d00`) | |
| 2 million letters | **9.2 s** | **25.5 s** | **49 s** |

The steps themselves take as long as before. A log in a paragraph cost as much before the step, so this is what it costs to read all of a field, and the step's call on its cost does not say it.

The cause: the words of every kept page are looked through for a secret that stands in pieces, also where no secret is known (`withoutTogether` in `src/template/pieces.ts`). Tried: it gives the text back where none is (one line): 24.8 s become 12.7. The other half at `004257833` is step 5fm's: the reporter makes a hash of each word (`hashSecret` in `src/records/told.ts`), which step 5fo has in hand.

## Small points

- **Six names of `WHOLE_ATTRIBUTE` have no guard**, those that a drawing needs: a style or a path cut at 500 letters draws wrong. `attributes.test.ts` could go over the pattern's own names.
- **Of 34 put-backs of my own, six more go unnoticed:** the hash that a correction leaves behind (`src/snapshot/merge.ts`), the `value` attribute in what is told of a read (`src/steps/frames.ts`), `|=` asked of a beginning, a change of a name alone (`src/snapshot/outline.ts`), a secret's `value` named among the cut ones (`src/watch/stood.ts`), and the mask of an app's password box in `uiaToMarkup`, which changes nothing.
- **White space in front of a long attribute is dropped in what is kept,** so `[data-x^="  open"]` is said not to be there and `[data-x^="open"]` is. Tried: it stays (two lines).
- **A value of one long word that changes** is told as `its value changed after its first 1 letters`. It is the sign that is counted.
- **`[name="…"]` with exactly the words that are kept** stops, though the value is known to be longer.
- **In an app, `ensure no Textbox is "zz"` stops at the password box and `ensure no Textbox containing "zz" exists` holds.** The step's call has a search leave the box out. My recommendation: a search that finds nothing else says that it cannot tell, as on a stored page.
- **The page as data takes longer where much stands in much:** 95 ms in place of 3 with 5,000 words in 60 boxes one in another, 197 ms with a log of 2 million letters. An ordinary page of 6,000 elements takes 13 ms.
- **The XPath 3 of the package sees PlayBlocks' own marks** in `@*` (older).

## For Dan's look

- **What is kept of a picture written as text** (finding 1): that it is one, or what kind of file it is. Recommended: the kind, some ten letters each.
- **Whether a search of an app may pass over a password box** (small points). Recommended: it says that it cannot tell where it finds nothing else.

## What a read costs

The step's own commit beside the one before it, on pages made up for it, the middle of seven reads:

| Page | A read before | Now | The markup | Held for each read |
| --- | --- | --- | --- | --- |
| a table of 3,000 rows | 264 ms | 255 ms | the same | the same |
| 3,000 elements with 700 letters of data each | 219 ms | 231 ms | 1.86 MB, now 1.94 | 14.1 MB, now 15.0 |
| 300 elements with 60,000 letters each | 219 ms | 248 ms | the same | the same |
| 300 pictures of 50,000 letters | 176 ms | 171 ms (at `a62b06d00`) | 0.05 MB, now 0.06 | the same |

Every read of a long page takes twice as long since step 5ec, which is no part of this line: 293 ms and then 527 for the table. `drawsBar` in `src/driver-browser/domsnap.ts` gathers what stands beside each element before it knows whether that holds more than it shows. Asked only then, one line, the table is read in 257 ms again. The lead has it.

## What passes with the mends

The unit tests of `snapshot`, `driver` and its drivers, `agent`, `watch`, `records`, `template` and `steps`: 1,198 of 1,200. The two ask for the exact `data:…` and for a cut value with no `…` at its end. On Chrome 17 files pass whole: `longread`, `longwords`, `past`, `pastvalues`, `cutsecret`, `livesession`, `writtencss`, `keptvalues`, `keptframes`, `headapart` and `ownbars` (`src/steps`), `written` and `copy` (`src/driver-browser`), `graft` (`src/driver-windows`), `begunsecret` (`src/records`), `glance` and `statedigest` (`src/agent`).
