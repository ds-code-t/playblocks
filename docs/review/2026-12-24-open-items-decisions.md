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
