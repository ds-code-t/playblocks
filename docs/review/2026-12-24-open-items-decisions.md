# Open items: Dan's decisions

Dan's rulings on `docs/review/2026-12-24-open-items-triage.md`, one heading per review chat. They are binding for the later chats. `L706` is line 706 of `docs/open-items.md` at `798e0ee`, as on the triage page.

## Category 0: the cornerstones

### 0.1 When a check cannot be sure

**Part 1, the place is missing: decided** (Dan, by voice, 2026-12-25)

- **Ruling:** a check that something is absent still passes when the place it looks in is not there (`ensure no Button in the "Contcat" Section`). It gives a warning, never a hard failure, and the warning can be overridden.
- **Why:** failing would mean guessing what the writer had in mind, which PlayBlocks does not do. Whoever wants to know that the place is there writes a separate check for it.
- **Against the triage lean:** (b), stopping, is turned down.
- **The override** (Dan, by voice, 2026-12-25): the usual way, nothing special to this warning. So it is an ordinary setting like `namedFallback` and `emptyEvery`: warn by default, or an error, or silent; set on the root profile, in a named profile, for one run, or on any block down to one step, and pinned like any other. Its name is not chosen.
- **Read from it by the chat, for Dan to correct:** `if` and `wait for` ask the same question and follow the same rule: the answer stays as it is, with the warning.
- **Settles:** L547 and L706 keep their answer, and so do L626, L627 and L777. The missing-place half of A1, B5, D6, E6, F4 and K4 stays as built.
- **Not closed by it:** bugs L2643, L2720 and L2766, which (b) was expected to close, stay open for chat N.
- **Follow-up work:** code and tests: the warning on every such line (L706: the Button line says nothing today, the email line warns), and the setting (none covers this warning today: `src/lexicon/evaluate.ts` always gives it).
- **Principle wording:** none changed by this ruling. The reworded "Never guess" line ("No" is an answer where nothing is in doubt; L1539, L1566) is not yet put to Dan.

**Part 2, whether a person can see it cannot be told: decided** (Dan, by voice, 2026-12-25)

- **Ruling:** keep as built. Words whose background cannot be told (on a photo, a gradient) count as visible, even where they may be camouflaged.
- **Why:** it is an edge case, and too complex to be worth handling.
- **Against:** (c), stopping on doubtful sight, is turned down.
- **Settles:** L538, L2329 and L2330 as built, and with them the doubtful-sight half of C1 and F4.
- **Not touched by it:** words in the very colour of a plain box behind them still count as not there (L1137); that stays with C1.
- **Follow-up work:** none in code.
- **Principle wording:** that doubtful sight counts as seen is written in no principle. Dan has not been asked for a line that says so.

### 0.2 How many

**Part 1, the words an action takes: decided** (Dan, by voice, 2026-12-25)

- **Ruling:** there are four: `the`, `the only`, `every` and `any`. Only `the only` takes a number (`the only 2`).
  - `the only`: exactly that many, or the step stops.
  - `every`: all of them, and it needs at least one (the setting `emptyEvery` changes that).
  - `any`: all there are, and none is fine.
  - `the`: the first that fits (part 2).
- **Place words are separate:** `the 2nd`, `the last`, `the first 2`, `every 2nd`, `any 2nd`.
- **Goes:** `a`, as in held call 49 of 2026-12-18.
- **A plain number is a count, not one of these words** (Dan): it belongs where things are counted (a Row that contains two Buttons), so `click 2 "Save" Buttons` goes; `the first 2` and `the only 2` say it. How a count is written is not settled here.
- **Why:** the Blockly editor offers the choices, so they can be few and fixed.
- **Settles:** the half of L22 that kept `a`. `the first 2` still wants two (L42, L376).
- **Follow-up work:** code, the grammar's definitions, generated docs, tests and examples: `a` and the plain number in an action.
- **Principle wording:** none changed.

**Part 2, what `the` does where two fit: decided** (Dan, by voice, 2026-12-25)

- **Ruling:** `the` is the first that fits. One or twenty makes no difference; it is an error only where there is none.
- **Overrides:** L22 as a whole (the recommendation of 2026-12-21, exactly one) and the triage lean; held call 49 stands.
- **Settles:** the stops where two fit `the` go (L871, L872, L1306, and those in B5, B7 and F1). Two rows that both fit (L1345) give the first, on a page of plain boxes as in a table.
- **Read from it by the chat, for Dan to correct:**
  - `the` takes one, so a plural after a bare `the`, or with no word at all, goes in an action (`click the "Pick" Buttons`, L1929): the line says `every`, `any` or `the only 2`.
  - It holds in a check as in an action: `ensure the "Save" Button is visible` asks the first one.
- **Follow-up work:** code, the note on `the` in the grammar, generated docs, tests and examples.
- **Principle wording:** none changed. "Never guess" says that finding again "never takes the first fit"; that is about a kept thing (0.5), not about `the`.

**Part 3, `any` in a check: decided** (Dan, by voice, 2026-12-25)

- **Ruling:** `any` means the same in a check as in an action: if there are any, it is so of all of them; where there are none it holds. `ensure any Checkbox is checked` fails with one of two checked. `every` is the same, but fails where there are none.
- **Why:** what is asked is not part of the filter. The line first finds the things, then asks it of each.
- **Goes:** `any` as "at least one" in a check, as built; `at least 1` says that (held call 50).
- **Settles:** L50 as built. Bug L2764 has its answer: `any Text does not contain "Plain"` means that none does, now as in the past.
- **Read from it by the chat, for Dan to correct:** `any of (…)` and `any of {{x}}` follow the same meaning.
- **Follow-up work:** code, the note on `any`, generated docs, tests and examples (tests on main hold the other meaning, such as those in `src/steps/ondriver.test.ts`).
- **Principle wording:** none changed.

**Part 4, `any` in a condition: open** (`if any "Error" Text is visible, …`, which by part 3 is a yes where there is none)

**Still to ask:** a plural with no how-many word in a check, a save and a loop (L1488, L1923); whether `the first 2` keeps wanting two (L42, L376) and a line that did fewer than it says fails (L284).
