# Step 5dy: the second pass

Chat `pass-5fl-1223`, 2026-12-23. This chat built none of what it checks. It proves the line of step 5dy (a text typed into a field read back from where its caret stood, and `set` that asks) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `811440776`, on Linux with Chrome 159, Node 22.24, two cores. The guards and the main case of findings 1 to 8 were run again at `e1f6d7bdf` (steps 5gb, 5fw, 6d-11 and 6d-10 in it) and stand; the guards and findings 1, 2, 8 and the pastes of 3 once more with steps 5gj, 5gs and 5er in it. "Older" means that the tree before the step (`e26f40a28~1`) does the same, "new" that the step brought it. "By hand" is a click, a pause and keys 40 ms apart. Each put-back was made alone in a scratch copy, the mends were tried together in another. Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| the guards | all three pass, on both trees. The line names no put-backs. Of 52 of this chat's own, 38 fail a guard and 14 go unnoticed (small points) |
| `enter` and `set` into masks of real libraries against a hand | 130 fields, all but 8 of them of 42 libraries, 746 answers on a page and a session: 679 are the hand's. Of the other 67, 8 are better than the hand's, 22 are stops that are right (the field is full, or takes no such text by hand either), 7 are the two libraries the step lists as left, 2 are no number by hand either. **28 are findings: a number with a unit (3), a text area that writes an emoji (1), a React field that chooses its text (5), and a field with no ink (small points)** |
| the same in a frame, in a frame of another site, in a closed shadow root and on a page six times slower | **hold**: 37 fields, 824 answers. None is worse than the hand's |
| `paste` | 122 fields, 244 answers, 205 of them what keys give. Of five fields compared with a paste from the real clipboard, three give the same, and **two with a unit stop (3). In an editor it lands in the middle now and then (8)** |
| several lines and editors | `enter` and `set` hold in Quill, TipTap, Lexical, Slate, CodeMirror, Trix and long text areas: the text goes behind the last letter |
| what hands on, sends, cuts or clears, told once | a chat, a scanner's field and tags by a comma, a space or a line are told once. **Not signs of another kind, a text in capitals, codes of a fixed length, a code's last box (7), nor a field that shows dots (2)** |
| nothing a person wrote is lost | **not so: findings 1, 2 and 5** |

**Findings 1 and 2 are urgent: what a person wrote is gone, and the line passes.** 1 is new. It went to the lead as it was found.

Mends of 1 to 6, 8 and a part of 7 were tried together, some 60 lines in `typedin.ts`, `caret.ts` and `gesture.ts` of `src/driver-browser`. What passes with them is at the end.

## Findings, most important first

### 1. Urgent: a text area that writes an emoji loses the text and what stood in front of it (new)

A chat's text area turns `:smile:` into its emoji as it is typed.

| It holds | The line | By hand | Now, on a page and a session |
| --- | --- | --- | --- |
| `Hi ` | `enter ":smile:"` | `Hi 😄` | **`Hi`** |
| `Hi there ` | `enter "ok :smile:"` | `Hi there ok 😄` | **`Hi there`** |
| `one ` (`react-textarea-autosize`) | `enter "x :smile:"` | `one x 😄` | **`one`** |
| `one two ` | a text with 👨‍👩‍👧 in it, where the script takes a letter out | all of it | **`o`** |

Every one passes. Of 140 such lines (20 texts, four beginnings, a field of one line and of several) 59 go wrong. Before the step none did.

The cause is in `takeOut` (`src/driver-browser/typedin.ts`). It presses `Shift+ArrowLeft` once for each unit of the text's length, and an arrow goes over a whole letter as it is drawn: an emoji counts two or more, a letter with its accent two. So it chooses too much. In a field of several lines nothing is typed anew after that. In a field written from right to left, `ArrowLeft` goes the other way, so a letter is lost or the emoji stands twice, in one line too.

For the same reason a mask that shows its blanks stops the line in a field written from right to left: `toItsPlace` goes away from the blank. Before the step it held.

Tried: count by `Intl.Segmenter`, turn the arrows round where the field is written from right to left (one more fact in `held`), and take out only where the caret then stands at the end of the front. None of the 140 goes wrong then, and the mask is filled.

### 2. Urgent: a field that shows dots of its own is emptied, or stops the line (older; the stop is new)

Many a page draws a PIN or a number of a person's that way: each letter becomes a `•` or a `*`, and the script keeps the real ones.

| The field | The line | By hand | Now |
| --- | --- | --- | --- |
| `****`, for `abcd` | `enter "ef"` | `abcdef` | **`ef`: what stood there is gone, and it passes** (older) |
| empty | `set` to `1234` | `1234` | holds it, and **stops: `it is still empty`** (new) |
| empty, dots but for the last | `enter "1234"` | told once | the page is told `1234` twice (older) |

Dots are no letters, so `wentIn` finds nothing of the text and `holdsSome` finds the field empty.

Tried: a field that shows as many signs as it should hold letters, each one the letter or a dot, holds the text. Each row is right then, and so is `•••-••-6789`.

### 3. A number with a unit behind it stops the line though it is right (new in part)

| The field | The line | Now |
| --- | --- | --- |
| IMask `num kg`, empty | `enter "1234"` | holds `1 234 kg`, and **stops: `the letters of the text stand in another order`** (new) |
| react-number-format, Mantine, `12 kg` | `enter "34"` | holds `1,234 kg`, and **stops** (before the step it lost a digit and passed) |
| react-imask, IMask, Maskito, `12 kg` | `enter "34"` | the same stop (older) |
| Inputmask `numeric`, `12 kg` | `enter "34"` | **`1.20 kg`, and passes** (older) |

7 of the 130 fields. The unit's own letters stand behind the text, where `wentIn` looks for them in front. So the text goes in twice, and what stops the line is the stop for a turned text. And `paste "1234"` into the empty IMask field stops (`it still holds " kg"`; older), where Ctrl+V after a click gives `1 234 kg`: the mask puts the caret in front of its unit, and the `End` key takes it behind.

Tried: a number goes in front of the unit that stands behind a number, and the caret stays there where the mask put it. All are right then, the pastes and Inputmask's (`1,234 kg`) too, and most at the first go.

### 4. `set` stops where the field held that very value, written its own way (new)

| The field holds | `set` to | It holds in the end | Now |
| --- | --- | --- | --- |
| `(555) 123-4567` (a field of my own) | `+15551234567` | the same | **stops: `it holds what it held before`** |
| `5` (PrimeReact, PrimeVue) | `05` | `5` | **stops** |
| `5 kg` (v-money3, Inputmask) | `05` | `5 kg` | **stops** |

Over any other value each passes. So a test that fills a form passes the first time and stops the second. 4 of 37 fields of real libraries do it.

Tried: it holds the text where all its letters are in the text, in their order, but for the unit. All are right then, and the guard's field that puts its number back still stops. Left: a value written in other signs (`123` as `١٢٣`, `12` as `twelve`). Those stop loudly.

### 5. A React field that chooses its text once it has the focus loses a part, and passes (older)

`onFocus={(e) => setTimeout(() => e.target.select())}`, or by `requestAnimationFrame`. The field holds `Ada`, and the line is `enter " Bo 12"` or `enter "xyz"`.

It should hold `Ada Bo 12` and `Adaxyz`. Of 96 lines on the first tree 21 end otherwise, on the later one 40: `Bo 12`, ` Bo 12`, `xyz`, and `12` now and then. All pass.

React hears the focus at its root, so `pressForText` finds nobody who hears the field, and waits for nothing. The text is chosen in the middle of the typing. Then `handedOn` takes `12` for the last piece of a box of tags. And where the text was chosen before the first look, `had` says that nothing stood in front.

Tried: one turn of the page's own clock before the first key, in a field that holds something. 0 of 96 end otherwise then. One that waits 50 ms still may (2 of 64). It costs nothing that the measure shows.

### 6. `set` puts the text behind a value that comes back, and passes; `clear` passes over it (older)

A field for a number of things, as many a React page writes it: `onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))}`.

| It holds | The line | It holds in the end |
| --- | --- | --- |
| `3` | `set` to `5` | **`15`, and passes** |
| `3` | `set` to `17` | **`117`, and passes** |
| a field that never changes, `12` | `clear`, or `set` to `""` | **`12`, and passes** |

The field is emptied, the script puts `1` there, and the text goes in behind it. A person who chooses all and types over it gets `5`.

Tried for the first two: where letters alone stand in a field that was just emptied, they are chosen before the first key. They are right then, and every mask is as it was. For the third my recommendation is that `clear`, and `set` to nothing, ask whether the field is empty but for signs of its own. Not tried.

### 7. Told twice where a hand tells it once (older; the step mended the most)

| The field | `enter` | The page is told |
| --- | --- | --- |
| a code's last box that keeps its last digit (`value.slice(-1)`), holding `3` | `6` | **`123456`, `123453`, `123456`: the old code once more in between** |
| tags by a comma, in small letters | `Red,Green` | `red` twice |
| tags by `/` or `+` | `red/green` | `red` twice |
| codes of four | `123456` | `1234` twice |
| a sum | `2+3=` | `2+3=` twice |
| a line's own beginning, `SKU-`, that comes back once four digits are in | `1234` | `SKU-1234` twice, and the line stops |

Tried, and right then: the first (one letter typed and one letter there: it is in), and tags by any sign and in any letters. A wider rule for the first, that any one letter left is the last of a box, is wrong: a React field that is slow to write its letters then passes with `i` for `Cid Di`. The last three were not mended. For those the letters that arrive would have to be heard from outside, as each comes.

### 8. `paste` into Trix and TipTap lands in the middle now and then (left)

Three lines, `one`, `two`, `three`, and `paste "Y"`. By the step's call it goes behind the last letter. Of 12 pastes each, in the middle:

| | the first tree | the later one | with step 5gs's paste | with the mend |
| --- | --- | --- | --- | --- |
| Trix | **5** | **2** | **6** | 0 |
| TipTap | **2** | 0 | 0 | 0 |
| Quill, Lexical, Slate, CodeMirror | 0 | 0 | 0 | 0 |

The editor learns where the caret stands a moment after `Control+End`, and the paste is there first. Tried: one turn of the page's clock after that key, in `toItsPlace`.

### 9. Small points

- **Put-backs that no guard notices.** In `typedin.ts`: a field that holds what it held is right; a sign in front of the last piece; `holdsSome` asks what is edited in place; `SHOWS_IN` of 0; the second look; a mask that took nothing is emptied (`kept`); the caret for the second go; the pause after the second go; the same turned text twice stops the line; `(lettersOf(front) || !has.line)`; the pause after the taking out. In `caret.ts`: the focus in another field by then; `full`. In `held.ts`: `NO_ANSWER`.
- **Still typed twice, and as by hand in the end:** letters left out of a field of names (`Bob3`), a number held to 100, `straße` in capitals, `½` for `1/2`, a text that a script cuts. The step lists most. A full field whose text begins with a zero (`0012`, six letters long) is new; mended with the rest.
- **A code editor whose own letters are clear** (`react-simple-code-editor`, a drawn copy under it) cannot be written into once it holds something: `hidden (no ink)`. Older, and not of this step: `src/driver-browser/domsnap.ts`.
- **vanilla-text-mask in a closed shadow root** ends with `(51_) ___-____` for ten digits, and passes. By hand it ends with `(5__) ___-____`: the library cannot find its caret there.
- **PrimeReact's mask given one digit too many** (`set` to `+15551234567`) ends with `(555) 123-4567` or with `(155) 512-3456`, by hand with the second.
- **AutoNumeric, PrimeReact and PrimeVue as money** hold `12.00` after `12`, so `enter "34"` stops: there is no room. By hand AutoNumeric chooses all, so `34` takes its place. The stop says to use `set`, which is right.

## What was run

- **Real libraries,** each field on a page of its own, empty and begun with keys, by `enter` and `set`, beside a hand that empties the field and one that types over it. Inputmask, IMask, Cleave.js, cleave-zen, @react-input/mask and /number-format, maska, AutoNumeric, Maskito, vanilla-masker, vanilla-text-mask, intl-tel-input, libphonenumber-js, jQuery Mask Plugin, jquery.maskedinput, maskMoney, Tagify, Tom Select, flatpickr, react-number-format, react-input-mask, react-text-mask, react-imask, PrimeReact, react-phone-input-2, react-phone-number-input, react-currency-input-field, input-otp, react-otp-input, Material UI, Ant Design, Mantine, react-select, React Aria, react-datepicker, react-simple-code-editor, react-mentions, react-textarea-autosize, vue-the-mask, PrimeVue, v-money3 and Element Plus. In 67 of the 373 answers of a session the text was typed twice.
- **Fields of this chat's own:** 47, with what each hears and hands on; 140 lines of emoji and of right-to-left text; six React fields that choose their text, 192 lines; a mask on a page that each key holds up for as long as 1.2 seconds, and on three pages at once: right.
- **Lists that are typed in,** 14, of seven libraries and one of my own, by `select` and `set`, on both trees: the same on both.
- **What it costs:** a line into a plain field takes 234 ms, before the step 203; with 30 frames in the page 444 and 348 (the middle one of 30, one run at each tree). With the mends 222 and 389.
- **With the mends together:** all 746 answers once more: finding 3's 16 stops and two wrong amounts are right, and so are those of findings 1 and 5; 47 of the 373 texts are typed twice. One answer was worse, by the wider rule that finding 7 says is wrong. Without that rule the same field was right 12 times of 12, and 144 answers of six fields were the hand's. What the mend of finding 4 says of a unit came last: with it, the guards, seven of the libraries' fields and this chat's own. The guards of the step, `fieldkinds`, `fieldsecret`, `held`, `pasted`, `typedplain`, `typedvalue`, `typedsecret`, `typedlist`, `drawnanew` and `drawnaway.e2e.ts`, and the 576 unit tests of `src/steps` and `src/driver-browser`.

## Calls for Dan

- **A field that shows dots of its own (2):** my recommendation is that as many dots as letters count as the text, since nobody can see more than that.
- **`set` to `5` where the script makes `1` of an empty field (6):** my recommendation is that it ends as `5`, as when a person types over it.
