# Step 5ct: the second pass

Chat `pass-5du-1223`, 2026-12-23. This chat built none of what it checks. It proves the line of step 5ct (a text typed into a mask, and a kept thing's place or state) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `438ecc96` (step 5ct on 5cp), on Linux with Chrome 159, Node 22.24, two cores. The guards and the main case of findings 1 to 5 and 7 were run again at `82bc7d99` (steps 5cg, 6a.8, 5cz, 6c-10, 5cq and 5dj in it), finding 10 at `e6436a7e`, and stand. "Older" means that the tree before the step (`438ecc96~1`) does the same, "new" that the step brought it. Each put-back was made alone in a scratch copy. "By hand" is a click, a pause and keys 40 ms apart. Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the put-backs | hold: all three files pass, on both trees, and each of the 15 put-backs the line names fails the file it names, for its own reason. Of 14 beside them, nine go unnoticed (small points) |
| (2) masks of real libraries | 70 fields of 25 libraries, 584 answers on a page and a session: as by hand 525, against 447 before the step; stopped 11, against 31; otherwise and passed 48, against 106. 29 of the 48 are wrong. In frames, frames of another site, open shadow roots and on a page six times slower the masks tried are right. **Not a mask that fills from the right, and a begun field whose mask hides while it is empty (4), React's (5), a closed shadow root (8)** |
| (3) what it costs | where nothing listens, nothing that the measure shows; where a script hears both the press and the keys, 20 to 25 ms; with 30 frames in the page, 50 to 100 ms. A text typed twice takes twice as long and more, **and a long one 13 seconds (9)** |
| (4) fields that hear their keys and are no masks | **not clean: a text that a field hands on goes in twice (2)**; those that leave letters out, cut, or write an amount their own way end as by hand, and hear the text twice (9). Fields that leave the page, go away or move the focus on are right |
| (5) texts a person wrote with `_` in them | **not clean: what stands behind two of them is wiped (1)**, and in an email field the text goes in the middle (4) |
| (6) a secret typed twice | in no title, log, record or library file, neither whole nor as the first go turned it. Playwright's trace holds both (step 5dm's; small points). **Not what the page's console says of it in groups (10)** |
| (7) things kept by a place or a state | 42 ways to say it, up to nine changes each, with ids and without, on a page and a session, and six ways in an app's window: a thing that is gone is never taken for another where its own words or those in front of the line say a number, `last` or a state. **Not where they hold a name (3), nor a place said by another thing (7)** |

The line cannot be struck yet. **Findings 1 to 3 and 10 are urgent**: 1 and 2 are new, wipe or double what a person wrote, and pass (step 5dy); 3 is older and presses in another row; 10 is older, a secret in clear.

Mends of 1, 2, 4, 7, 9 and of a part of 6 were tried together in a scratch copy, some 110 lines in seven files: what passes with them is at the end of the page. Of 3 half is mended, of 5 nothing; 8 and 10 were not tried.

## Findings, most important first

### 1. Urgent: `enter` wipes what stands behind two `_`, and passes (new; step 5dy)

In every field whose own script hears its keys. A plain text field of a Vue or an Angular form is one, Vuetify's too.

| The field holds | The line | By hand | Now |
| --- | --- | --- | --- |
| `Invoice__c` | `enter "2"` | `Invoice__c2` | **`Invoice2`** |
| `my__block` | `enter "__el"` | `my__block__el` | **`my__el`** |
| `a __ b` | `enter "c"` | `a __ bc` | **`a c`** |
| a textarea, `const my__var = 1;` and a second line | `enter "x"` | both lines, and `x` | **`const myx`** |

Every time, on a page and on a session. The text goes in right the first time. Then `typeReadBack` in `src/driver-browser/typedin.ts` takes the two `_` for where it went in (`blanksIn(had.text)?.to`), though the caret was at the end. So it finds the letters in another order than it looks for, empties the field, and types only what stood in front of the `_`, and the text.

Tried: `held` gives the caret too, and what stands in front of it and behind it is what the field held. All are right then.

### 2. Urgent: a text that a field hands on goes in twice, and passes (new; step 5dy)

| The field | `enter "red,green"` by hand | Now |
| --- | --- | --- |
| Angular Material's chips, PrimeVue's, and a box of tags of my own | `red`, and `green` in the box | **`red`, `red`**, and `green` in the box |
| the same with a space (`ada bo cid`) | `ada`, `bo` | **`ada`, `bo`, `ada`, `bo`** |
| a command in the text (`/todo milk`) | one entry | **two** |
| a code's field that leaves letters out and sends itself when it is full | sent once | **sent twice** |
| the same, and it asks `ok?` with a dialog that the line accepts, on a page | yes | **the second is dismissed, so no** |

The step's rule is that an empty field handed the text on. One that keeps the last piece did too, and is typed into anew.

Tried: the text is typed again only where the field took none of it, holds the same letters in another order, showed a mask's blanks, or holds a sign that nobody typed. What a box of tags keeps is a piece of the text and has none. Each line above is right then, and so is every mask that was.

### 3. Urgent: a kept thing's words are read with the names in them as they stand later (older)

```ts
await pb('for every Row as "r", if the Checkbox in {{r}} is checked, save the "Pick" Button in {{r}} as "x"');
// that row is deleted
await pb('click {{x}}');   // presses Pick in the last row of the loop, and passes
```

| Kept as | The name afterwards | `click {{x}}` once the thing is gone | `click {{x.query}}` with the page as it was |
| --- | --- | --- | --- |
| `the "Pick" Button in {{r}}`, in a loop | the loop's last | **another row's**, on a page; on a session it stops since the step | **another row's**, on a page |
| the same, outside a loop | `save … as "r"` again | **another row's**, on both | **another row's**, on both |
| `the Row containing "{{who}}"` | `save "Eve" as "who"` | **Eve's**, on both | **Eve's**, on both |
| `in {{r}}, save the "Pick" Button as "x"` | any | stops | right |

The thing keeps its words with the reference in them, and `findKept` in `src/steps/named.ts` reads them anew. The run log warns that the other way of finding was used.

Tried: words with a reference in them say no more than a place does, so `{{x}}` stops. That mends the third column but for `containing {{who}}` with no quotes, and not the fourth. My recommendation: a thing is kept with its names worked out, a kept thing in them as that very element. Then `.query` looks where it was looked for, as `src/steps/README.md` says.

### 4. Fields that get another text than by hand since the step (new)

| The field | The line | By hand | Now |
| --- | --- | --- | --- |
| a mask that fills from the right (Inputmask, `numericInput`) | `enter "123456"` | `1234.56` | **`123456_.__`**, 20 of 20 |
| @react-input/mask as it comes, begun: `+1 (555) 1` | `enter "234567"` | `+1 (555) 123-4567` | **`+1 (155) 512-3456`**, 30 of 30; before the step letters were lost |
| `type="email"`, longer than the field, with `__` in it | `enter "x"` | at the end | **in the middle** |

All pass, on a page and a session. (a) The mask puts the caret itself, at the right, and the arrow keys take it to the first blank. Tried: no arrow where a script of the field hears the press. (b) The mask shows none of its signs while it is empty, so its own `1` is typed as if it were the text's. Tried: what stood in front stays, and only what is behind it is taken away (`End`, `Shift+ArrowLeft`). (c) Such a field tells no caret, and `CARET` in `caret.ts` answers that nothing is to be pressed. Tried: `End` where the caret is not told. All three are right then.

### 5. Fields of React that move the caret after each key (older; a call of the step's)

`react-phone-number-input`, 60 lines (`enter` into an empty and a begun field, `set`): **56 leave a number with a digit or more missing**, such as `(555) 123-456`, and pass. By keys 15 ms apart it is right, 10 of 10. React hears everything from the page's root, so `heardOn` says that nobody hears the field, and nothing is read back. The step lists it for the press; it is the keys that cost a digit. On a busy machine PrimeReact's mask was wrong in 4 of 16 answers too, at rest in none of 100.

Not mended by what was tried: asking the field's surroundings too, which costs nothing that the measure shows, and then a longer rest before the second go. The field is read back then, and the second go is as wrong as the first. My recommendation: where the page hears the keys from its root and the field writes signs of its own after the first letters, go on at a hand's pace from there.

### 6. `set` passes where the field does not hold the text (older)

| The field | `set` to | It holds, and the line passes |
| --- | --- | --- |
| @react-input/mask, begun | a phone number | nothing, 6 of 30 |
| react-number-format, begun | `5551234567` | `+1 (555) 555-1234`, 9 of 60 |
| a digits' field | `abc` | nothing |
| a field whose script puts its value back | `34` | `12` |

`enter` fails where a field took none of the text; `set`, which says what the field is to hold, asks nothing. The second is a mask that undoes the choosing of the old text by a timer. Tried for it: 50 ms after the press where the field shows blanks. Then 120 of 120 are right. For the others my recommendation is that `set` asks as `enter` does.

### 7. A place said by another thing (older)

After `save the Row below the Row containing "Di" as "x"`, that row gone and another in its place, `click … in {{x}}` presses in the other. `between` does the same, and `the "Pick" Button in the Row below …`; with the place in front of the line it stops, since the step. `toldAsItStood` knows numbers, `last`, `next` and states, no relation. So with `the Textbox that has no value`, where `the empty Textbox` stops.

Tried: a relation but `in`, `of` and `contains` counts as a place. Then all but the last are right.

### 8. A mask in a closed shadow root is not read back (older)

jQuery Mask Plugin, @react-input/mask and vanilla-text-mask there leave a turned or a cut number and pass, as before the step: `held` begins at the element that has the focus, and cannot look into the root. `heardOn` can, since it has the element pressed. My recommendation: `held` is asked of that element as well.

### 9. Typed twice where nothing was wrong (new)

| The field | What it costs |
| --- | --- |
| a textarea of 560 letters that a script cuts at 565 | **13 seconds**, 581 events for 10 |
| masks with letters for blanks (`dd/mm/yyyy`, `XXXX`), and those that begin with a `0` (Inputmask's currency, vanilla-masker, v-money3) | the text twice, 30 of 584 answers; the page hears two numbers |
| a digits' field given a letter, a cut, an accent taken off, a number held to 100 | the text twice (the step lists the first) |

The rule tried for finding 2 leaves out all but the emoji a field writes for `:smile:`, and the first once a field that holds more than 64 letters is not typed into again.

### 10. Urgent: a secret that the page's console says in groups stands in clear, but for its first letters (older)

`{{secret:CARD}}`, `4539148803436467`, goes into a plain field, and the page's script writes to its console what it was given, four digits at a time. `test-results/…/watch.ndjson` holds `Card ****** 1488 0343 6467`, after each key and whole. The same words on the page, in the field or in an element, are masked in every file.

A call says that a secret of eight letters or more is that secret in any text of the page, in groups too. `pageSays` in `src/template/typed.ts` learns how a page writes it from what stands on the page, and nobody shows it the console. My recommendation: the watch gives it the console's lines before it masks them. Not tried.

### 11. Small points

- **Put-backs that no guard notices,** all in `typedin.ts` but the last: a full field (`has.full`), the stop for a turned text, the page's own clock, `OF_A_MASK`, the focus in another field by then, the note in the log, the second pause, `NO_ANSWER`; one of a set in `toldAsItStood`.
- **The stop for a turned text** is not reached where both goes give the same: a field whose script puts the caret in front takes `12345` as `54321`, and the line passes. By hand it does the same. The call says that the same letters in another order still stop the step.
- **What a person wrote with `_` behind a sign** is a mask's: `enter "Ada"` into a textarea with `Name: ______` gives `Name: Ada______`. The step lists it; for a textarea I would take the end.
- **The press may land on the two `_` itself,** and is then taken for the mask's: 2 of 80 names and widths, `user__first_name` in a field 60 pixels wide.
- **A field that lets no arrow through** gets up to 100 of them: 1.2 to 1.5 seconds.
- **`paste` into fields that hear keys alone** (vanilla-masker, maskMoney) leaves the bare number. Before the step the `End` pressed in an empty field happened to wake two of them.
- **Playwright's trace holds the turned number too,** `(555) 123-5467` for `5551234567`: step 5dm masks by value, and does not find that one.
- **Inputmask tells `oncomplete` up to ten times** where a hand's typing tells it once, before the step too: its answers come after the last key.

## What was run

- (1) The three guards on both trees; the 15 put-backs of the line, two of them in a second way, and 14 beside them. What each failed with was read.
- (2) 292 lines, each on a page and a session, at each of the two trees, beside a hand: `enter` empty and begun, `set` begun, `paste` empty. Inputmask, IMask, react-imask, jQuery Mask Plugin, jquery.maskedinput, maskMoney, Cleave.js, cleave-zen, @react-input/mask and /number-format, maska, AutoNumeric, Maskito, vanilla-masker, vanilla-text-mask, intl-tel-input, libphonenumber-js, react-number-format, PrimeReact, react-phone-input-2, react-phone-number-input, react-currency-input-field, input-otp, vue-the-mask, PrimeVue and v-money3. Three such runs went at once, so the machine was busy; 27 lines were run 10 to 20 times more by themselves. ngx-mask by three lines. Six masks in five places and on a slowed page, 144 lines.
- (3) 30 lines of each kind in seven pages, at both trees; the middle one is told, and two runs of the same differ by up to 40 ms.
- (4) and (5) 40 fields of this chat's own, and those of Vue, Angular Material, Vuetify and PrimeVue. Tagify and Tom Select were as by hand; Choices.js, Selectize and Bootstrap Tags Input did not come up in this page.
- (6) Three masks whose page repeats what is typed, or not, and a plain field whose page says it in groups in four ways, in a run with every kind of file.
- (7) 1,008 lines, 224 more with another row in the gone one's place, 72 with a name in the thing's words, and 84 in an app's window that this chat played; no live app.
- With the mends together: the three guards, `typedplain`, `typedvalue`, `typedsecret`, `fieldkinds`, `fieldsecret`, `pasted`, `held` and `givenline.e2e.ts`, and the 565 unit tests of `src/steps` and the drivers. The rule for a reference in a kept thing's words and the last line of finding 9 came later: with them, `named` and `blanksfield.e2e.ts` alone.
