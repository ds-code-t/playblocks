# Word identities: where several written forms are one word (2026-12-12)

Asked by Dan, typed, 2026-12-12 16:22, right after holding that a how-many word is one identity with two written forms (`every Row` / `all of {{names}}`): "check for similar opportunities where word form variations can be grouped under the same word identity". Chat `hold-1212b`, written 16:25. **Candidates only when written.** Since then candidates 1 to 4 were held one by one and locked by Dan at 21:30 with the rest of the call (`docs/design.md`); candidate 5, `wait`, is paused; 6 to 12 are not yet gone through. For the phase 0 spec and the phase 1 audit of the core redesign (`docs/design.md`, "The core redesign, planned in phases").

**The test** (held 16:22): a form is the same key in a different position, chosen by what follows; a duplicate is a second word in the same position, and goes.

**How it was checked:** the word tables of the core were printed (the verb keys with their words, the coupling words with their forms, the count and position words), and about 60 sentences were put through the core's reader to see which forms read where and what each is written back as.

## Already one identity in the code (the shape to copy)

- **Coupling words**: one word, a filter form and claim forms (`containing` / `contains` / `contain`; `with` / `has` / `have`; `in` / `is in` / `are in`). Twenty words, all the same shape.
- **States**: one word, three forms (`checked Row`, `that is checked`, `is checked`), locked in batch 26.
- **Types**: singular and plural (`Row`, `Rows`).
- **`it` / `them`**: one block whose form follows the grammar (batch 32). `they` added as the form for several things as the subject of a claim (held by Dan, 2026-12-12 20:03; `docs/design.md`).
- **`a` / `an`**: by the sound that follows.

## Candidates, clearest first

### 1. Comparison words: in a count, and on a value

**Held by Dan, 17:13, locked 21:30** (`docs/design.md`), except `exactly` beside `equals`, which was not covered.

`more than 3 Rows` and `is greater than 3`; `fewer than 3 Rows` and `is less than 3`; `at least` and `at most` in both places; `exactly 3 Rows` and `equals 3`.

Tested: each form reads only in its own position. `ensure more than 3 Rows are checked` and `ensure the Rows count is greater than 3` read; `ensure greater than 3 Rows are checked` and `ensure the Rows count is more than 3` are refused. So they already behave as two forms of one word. In the code they are two lists (`COUNT_WORDS` and the coupling words).

One identity each (more, fewer, at least, at most, exactly), with a form before a counted noun and a form after `is`.

### 2. Relations as openers

**Held by Dan, 20:12, locked 21:30** (`docs/design.md`): an opener is a relation word standing in front, a filter on everything after the colon; every relation can open a scope.

`in the Table, click the Cell`, `below the "Orders" Heading, click the 1st Link`, `near …`, `above …` are the relation words (`the Cell in the Table`, `the Link below the Heading`) standing in the opener's position. `in` as a context and as a relation was closed as one meaning at 02:16. In the code the opener is a separate key, `context`, holding five words (`in`, `not in`, `below`, `above`, `near`).

One identity per relation, with the opener as one more position; then every relation can open a scope, not five of them.

**Wrong today, found while checking:** `below the "Orders" Heading, click the 1st Link` is written back as `under the "Orders" Heading, …`, and `under` (dropped at 02:17) no longer reads. A step with a `below` context, opened in the Workbench and saved, stops reading. (The night build removed `under` from the reader and left it in the writer.)

### 3. Failure modes after `if`

**Held by Dan, 20:59, locked 21:30** (`docs/design.md`): each failure mode is one word with a form inside a condition; `verified` and `able to` are forms, not similar words.

`verify <step>` and `if verified <claim>`; `try <step>` and `if able to <step>`; `ensure` (unwritten on an action) and a plain `if`. All read today.

One identity per failure mode (stop, note, ignore), with a form in front of a step and a form after `if`. `verified` and `able to` then stop being words of their own.

### 4. Tense on a claim

**Held by Dan, 21:21, locked 21:30** (`docs/design.md`): two tenses, `is` and `was`, on every claim; `has become` and `has appeared` dropped. His yes came before the check against the 12-04 lock (below) was put to him; at 21:24 he kept the hold: "it would just be done with two different checks, that was not there before and is now".

**Talked over by voice, 21:00 to 21:04, not held** (recorded 21:06). Dan: every past tense reaches back by the same rule, to the last phrase or step by default, or over a window that is named (`was displayed in the last 5 seconds`, where `in` does its usual narrowing, over time and not place); and `has become visible` should not be an option at all ("you can just say it's currently" visible, and what it was before "is a separate check … that's only confusing"). That would leave `is` and `was`, with `has become` and `has appeared` both gone. To check against the record before it is held: how far `was` reaches back today. **Checked 21:22:** the tenses are locked (Dan, voice, 2026-12-04 12:56 to 13:06; `docs/plan.md`, "Every check gets a tense"; `src/steps/tense.ts`). `was` is true if it was so at some moment since the last block, now included; the window is "since the last block" by default and can be named (`was visible in the last 5 seconds`), as Dan said. The new tense (`has appeared`, `has become "x"`) is not "is so now": it is true only if it was not so when the last block started and became so after, whether or not it still is (the lock's example: a second "Saved" toast, not the old one still fading). `is visible` and `was visible` both pass on the old toast, so dropping the new tense removes that one check; without it the step waits for the old one to go, acts, then checks `was visible`. To put to Dan before anything is held.

`is checked`, `was checked`; `is "Done"`, `was "Done"`, `has become "Done"`; `is visible`, `was visible`, `has appeared`.

Tested: the "new" tense reads in two cases only, each with its own words: `has become` with a value, `has appeared` for `visible`. `ensure the "A" Checkbox has become checked` and `ensure the "Saved" Text has become visible` are refused.

One tense dimension on every claim (now, before, new), so `has become checked` reads. `has appeared` is then either the form `visible` takes in the new tense (an irregular form, stored in its entry) or a duplicate of `has become visible`.

### 5. `wait`

**Paused by Dan, 21:30, to revisit; not held** (recorded 21:32). Talked over by voice from 21:25: Dan asked whether `for` is needed at all ("it seems kind of … duplicating": `wait for the "Done" Text` is `wait until the "Done" Text is visible` with the claim unsaid), then whether `for` could be the only word (`wait for 2 seconds`, and `for` in place of `until`), then noted that a state in front of a type is a filter, so `wait for the checked Checkbox` would wait until one is there, the check every action makes. Claude's view: two shapes, a time (`wait 2 seconds`) or `until` and a claim; `for` dropped, since `until` takes an ordinary claim unchanged, is needed for what a description cannot say (`wait until {{count}} is greater than 5`, claims joined by `or`), and `for` would only ever be the second spelling. Still to bring up when it is revisited: the two words for the time limit (`up to` and `within`), below.

**Tested 21:24, for the walk-through:** `wait for 2 seconds` reads and is written back `wait 2 seconds`; `wait for the "Done" Text` and `wait until the "Done" Text` both read and are kept as typed; `wait for the "Done" Text to be visible` and `… to disappear` are refused. The time limit has two words, each in one shape only: `wait up to 5 seconds for the "Done" Text` reads and `wait up to 5 seconds until … is visible` is refused; `wait until … is visible within 5 seconds` reads and `ensure … is visible within 5 seconds` is refused; `wait at most 5 seconds for …` (the held comparison word) is refused.

`wait 2 seconds`, `wait for the "Done" Text`, `wait until the "Done" Text is visible`, `wait up to 5 seconds for …`. One key in the code already. The word after `wait` follows what comes next: nothing before a duration, `for` before a thing, `until` before a claim. Worth writing down as forms so nobody takes `wait for` and `wait until` for two verbs.

### 6. `times`

`click the "Add" Button 3 times` and `repeat 3 times:`. The same count in two positions: after a phrase, and as an opener. With "no loop kind" (held 14:22), `repeat 3 times:` is an opener whose how-many is a number of times.

### 7. Negation as a form (Dan to decide: it reverses a drop of 15:34)

Every word has a negated form: `is not checked`, `does not contain`, `not containing`, `has no Cell`. For `with` the filter's negated form reads today as `the Row not with a Cell`; `without` was dropped at 15:34 as a duplicate of it.

By the test they are two words in one position, so one goes. English says keep `without`: it would be the negated filter form of `with` (as `none of` is the group form of `no`), and `not with` would go instead.

### 8. Units (Dan to decide)

`1 hour` and `2 hours` are agreement: forms. The abbreviations are second words in the same position: `2 s`, `2 sec`, `2 secs` are all written back as `2 seconds`, `2 min` as `2 minutes`; but `500 milliseconds` is written back as `500 ms`, the other way round.

Either the abbreviations go (the 03:15 rule), or each unit lists them as typed forms and prints one. Whichever it is, `ms` should follow the same rule as the rest.

### 9. Ordinal words (Dan to decide)

`second`, `fifth`, `tenth` read and are written back as `2nd`, `5th`, `10th`. `first` and `1st` both stay (held 03:13: `first` pairs with `last`; `1st` is the number form). `first from last` reads too.

One rule for all: a position has a number form (`2nd`) and, for the two ends, a word form (`first`, `last`). Then `second` to `tenth` are either forms the blocks turn into numbers, or gone.

### 10. Existence (Dan to decide)

`ensure the "Error" Text exists`, `ensure no "Error" Text exists`, `ensure the "Error" Text does not exist` and `ensure there is no "Error" Text` all read. `ensure there is a "Saved" Text` does not.

The first three follow from the rules (`exists`, the how-many word `no`, plain `not`). `there is no …` is a fourth way with no positive partner: a duplicate, unless `there is …` becomes the form `exists` takes at the front of a claim, in which case `there is a …` should read too.

### 11. `a` / `an` and `some` inside a relation (Dan to decide)

`the Row with a Cell` and `the Row with some Cells` both read and mean the same: at least one. Either `a Cell` is the singular form of `some` there and the blocks print one of them, or `some` is not offered inside a relation.

### 12. `until` and `while`

`repeat while the "Next" Button is enabled:` is `repeat until the "Next" Button is not enabled:`. `while` is the negated form of `until`. Both are natural English and both read. One identity with a negated form, or left as two words: a small call.

### 13. An outcome verb and its state (considered, not recommended)

`expand` and `expanded`, `collapse` and `collapsed`, `minimize` and `minimized`, `maximize` and `maximized`: the state is the verb's result. They look like one word in two forms, but a verb and a state are different kinds with different jobs, and `open` and `close` end in `visible` and `hidden`, which are other words. Better as two entries joined by a named link ("ends in"), which the registry can check: every outcome verb names one state.

## The reverse: one key holding different meanings

The same check shows keys in the older reader that hold several words which are not forms of each other. In a registry with one key per word these are split:

| Key in the code | Its words | What they are |
| --- | --- | --- |
| `mouse` | `press the mouse on`, `release the mouse`, `move the mouse` | three actions |
| `dialog` | `accept`, `dismiss` | two actions |
| `browser` | `set the browser's`, `save the browser's`, `clear the browser's` | three actions |
| `context` | `in`, `not in`, `below`, `above`, `near` | five relations (candidate 2) |
| `assert` | `ensure`, `verify` | two failure modes (candidate 3) |

And four keys hold duplicates dropped at 15:34, still in the table until the build: `click` (`click on`), `reload` (`reload`, `refresh the page`), `dblclick` (`double click`), `rightclick` (`right click`).

## What the registry needs from this

Each entry lists its forms by the position each one fits: before a type, before a group, after `is`, as a filter, as a claim, as an opener, after `if`, negated, by tense, by number. A form is then never a word of its own, and a word that sits in a position already filled shows up as a duplicate.

## Triage of everything left, against the lock of 21:30 (asked by Dan, typed, 23:00; written 23:07)

Dan: "Review these remaining issues with what we locked down for the previous ones in mind. Any of them got closed by themselves, or just need a quick confirmation to close?" Claude's reading; nothing here is held until Dan says so, one item at a time.

**Closed by what is already locked (nothing to decide):**

- Candidate 7, `without`: stays dropped (15:34, locked). By the 16:22 test it is a second word in the position of `not with`; by the opposites rule (14:27) a word that is only another word with `not` adds nothing.
- Candidate 13, an outcome verb and its state: two entries joined by "ends in"; nothing to decide. The reverse table: split by the registry (one key per word); `context` and `assert` were settled by candidates 2 and 3.
- `that is <state>` with no pick (audit, judgment call 7): the state's forms are one entry by position (12:30 registry); typed after a plain noun it reads, and the blocks print `the checked Row` (agreement is cosmetic, 15:38; a form typed in another position reads the same, 20:08).
- Type names, one spelling (audit decision 4): locked at 01:45 (G191); the core does not enforce it yet. A build item.
- The noun after `some` (audit decision 11): agreement is cosmetic and the blocks fix it (15:38).
- Audit decisions 1 (one reader), 6 (older drops), 7 (`as written`, now `precisely`, 13:00), 12 (batches 30 to 37, built in the phases), 13 (opposites, 14:27): settled by the lock.
- A saved list read as one value gives its last entry (audit decision 9): the locked saving rule says a plain read of a name gives the latest. The odd one out is `the /…/ match in`, which takes the first of several matches where `the Button` with several is an error (`E_AMBIGUOUS`); it should follow `the`.
- Pattern slashes against the code: a phase 1 check, not a decision. Chaining comparison words on one value: left out at 17:13.

**Need only a quick yes (Claude's proposal in each):**

1. Does the lock also take in the night's holds (02:03 to 03:25)? Several closures here rest on them (02:46 patterns, 03:13 `first`, 03:15 drops).
2. `exactly` (parked point b, and `exactly` beside `equals`): by the 17:13 rule `exactly 3 Rows` is the count form of `equals` (as `more than 3 Rows` is of `is greater than 3`), and a bare `3 Rows` its empty form (20:15); the blocks always print `exactly` (Dan, 15:10). Changes Claude's earlier view that they are two words.
3. `anything` is the form `Element` takes in front of an opener, not a new word (the 16:22 test: same meaning, another position).
4. Candidates 8 and 9: unit abbreviations (`2 sec`, `min`, `ms`) and ordinal words (`second` to `tenth`) are written forms of the value, like a date's (13:29; units are value types, 14:22): read, and printed one way: the full unit word (`500 milliseconds` too, not `500 ms`), the number for a position (`2nd`), and `first` and `last` at the ends (03:13).
5. Candidate 10: `there is no "Error" Text` goes. Nothing chooses it over `no "Error" Text exists` (same claim, free word order), so by the 16:22 test it is a duplicate; `exists` stays and `there is a …` is not added.
6. The adverb that forces a comparison as text (Left open): none is needed. A type word converts (14:22) and two texts compare as text, so `equals {{n}} text` compares as text and `equals "02" number` as numbers; `numerically` (13:08) goes too.
7. `overwrite the Textbox with "x"` (Left open): on a field it is a duplicate of `enter`, which already replaces what is there, so it goes. Only `overwrite "total" with "5"` on a saved name stays (it replaces the name's whole history), and needs a word other than `with` (the 02:30 precedent, `using`).
8. The page query `where the query is "css=…"` (audit decision 2, night call 1) goes, as locked at 01:45; a raw query lives in a type's or a named selector's definition.
9. `red`, `green`, `blue` (audit decision 5) go until the colour work; a registry entry carries its definition (12:30), and colour is its own type, so they come back as colour values, not states.
10. `get … matching` (audit decision 8) folds into `the /…/ match in`, the one way to read what a pattern finds (02:46).
11. A comma or a colon after `for`, `if` and `as` works as after `in` (follows from 12:30 and 20:57; never said).

**Still need a real talk:**

- Repeating and waiting, taken together: `wait` (5, paused by Dan), `times` (6), `until` and `while` (12). By the opposites rule `while` would go as `without` did; whether `repeat` stays as a word in front of `3 times` and `until`.
- `a`, `some` and `any` (candidate 11, widened): by the 16:22 test they are one word, at least one; the code already reads `any` in a check as `some`, with a hint. **Corrected 23:38:** wrong for `any` in an action, which is locked as each one there, nothing on none (2026-12-11 15:56); and `a` is settled by the 23:27 hold. Which form the blocks print where. Changes the 16:22 table, which lists them as separate keys.
- `every` inside a relation (parked point a; audit decision 10).
- `or` between verbs (Dan's deeper look, 20:00).
- The ZIP code list (audit decision 3): a licence choice, not grammar.
