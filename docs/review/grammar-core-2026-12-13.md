# The grammar at the core: report (2026-12-13)

By chat `grammar-review-1213`, on Dan's word at 17:18: "Integrate the project fully with the grammar engine and template approach at it's core", his answer on the five locked wordings ("Make and note any judgement calls, but ensure everything is complete with no excuses") and his word at 17:24: "Adjust for any incompatiblies by following the guiding principles of templating and decoupling. Make all judgement calls".

Nothing here is held or locked: every call below is for your review, one at a time.

## What is in place

- **One reader.** Every step `pb()`, the Workbench, the CLI and the agents read goes through the backbone (`src/backbone/`). `parseSentence` reads with the project's grammar and binds the one reading into the plan the runner runs (`src/steps/bind.ts`). The older reader is kept as `parseLegacy`, for `grammar.migrate` only; nothing runs through it.
- **One writer.** Every plan is written back in the grammar's wording (`src/steps/write.ts`, exported as `writeSentence`), and everything it writes reads back to the same plan. An unchanged line is written back as it was typed.
- **The project's grammar** (`src/steps/core.ts`): the shipped definitions, the project's element types (catalog, profiles, `registerCategory`), the names of its pattern library (`data/patterns.*`, as value types of a Match) and `grammar.json` at the project root (its own kinds, templates and words). The whole set goes through the proof before it is used; a set that does not pass is refused with the reason. A name no definition has is a type of its own (the fallback `Custom *`).
- **Binders, not grammar, carry behaviour.** Each verb's meaning is a binder keyed by the verb (`defineBinder`, which a project can replace). A verb a project adds with no binder runs as the project's own step of that name.
- **Moving older lines:** `npx playblocks grammar migrate <files> [--write]` reads each line with the older reader, writes it in the grammar's wording, keeps it only if the grammar reads it, and says whether the new line reads to the same plan. Lines it cannot move are listed with the reason.
- **The proof:** 134 templates, 395 words, 2,241 states, no conflict; 256 examples read, 37 refused.
- **Moved:** the project's own browser tests, the consumer examples (`examples/consumer`), the step lists of the page fixtures (`scripts/fixtures`) and the agent guide (`guide/writing.md`). Unit tests of the older reader call `parseLegacy`.
- **The phrase table (`PHRASES`) is in the grammar's wording,** each example as the writer writes it, and each reads back to itself (tested). The older table is `LEGACY_PHRASES`, for the older reader's own tests.
- **Tests:** `src/steps/core.test.ts` (reading, binding, the older forms and their plans, writing, a project's grammar file, `grammar.migrate`); the targeted unit run (steps, backbone, lexicon, cli, workbench, agent, mcp, describe) passes, 504 tests.

## Not finished, and why

1. **The browser tests were run in part.** The step browser tests that failed after the switch were fixed one by one (the runner read some of its own steps, such as `ensure it is checked`, which the grammar binds differently; see C30). The full run of the step and Workbench browser tests and the consumer suite is in the board note of this chat with its result.
2. **The Workbench's menus and rows are not yet built from the templates.** A one-line `until …, then <action>` shows as typed (C46), and the compare dropdown still writes the older quote style for ignoring case. `phrases.schema` now serves the grammar's words by kind (`grammar`), and what the blocks write and open goes through the grammar's writer and reader, so a block can only hold a line the grammar reads; the menus' own labels are still the ones they had (some name older verbs, such as `overwrite`, and write the grammar's wording). Building the menus from the definitions is the next step (open items).
3. **The consumer example suite (`examples/consumer`) is not green:** 224 passed and 21 failed in the last full run (Chrome only, Linux; Windows not tested), two fixed since. Every failure is behaviour, not wording; each is listed with its step, its cause and where to look in `docs/review/grammar-core-open-failures.md`.
4. **A few older forms have no wording** (the ones the tests and docs used are now tech debt in `docs/plan.md`, removed from them) (each says so when written, with the reason): a quiet condition after an action (`click … if visible`; written as an `if` before it), several gets in one step, a query written in a step (`where the query is`, dropped 2026-12-13 01:01: a type is defined by it), a linked map keyed by something other than its writer.

## Judgment calls

### How it fits together

- **C1. The backbone is the only gate.** No step reaches the runner without a reading. Reason: your 17:18 word, and AGENTS.md rule 24 (one grammar model; a sentence that breaks the grammar cannot be built).
- **C2. Readings bind straight into the runner's plan; no text is read twice.** Reason: decoupling; the reading is the meaning.
- **C3. The runner's own fields where they say it all, the lexicon's query where they do not.** A simple element is a description; anything with quantifiers, counts, parts, modifiers or data goes to the evaluator. Reason: every driver (browser, desktop, remote) runs descriptions today; the lexicon runs only in the browser.
- **C4. Verb behaviour is a binder keyed by the verb word.** A project replaces it with `defineBinder`; a verb with no binder is the project's own step. Reason: templating (the template says what can be written) apart from behaviour (the binder says what it does).
- **C5. The older reader is kept, for migration only.** Reason: you said old files are moved once (my reading of your answer); a second reader at run time would be a second logic space.
- **C6. Registered regex sentences (`registerSentence`) still run** when the grammar does not read a line. Reason: they are a project's own, not the older grammar; a project can move them to `grammar.json`.
- **C7. The project's grammar file is `grammar.json` at the root.** Reason: the backbone's loader already reads that shape (`grammar.keep`).
- **C8. An unknown capitalised name is a type of its own** (`the Order Card`). Reason: the record's fallback `Custom *` (row 9).
- **C9. The pattern library's names are value types** (`every caseId Match in "{{email}}"`). Reason: a project's vocabulary feeds its grammar, as its element types do.
- **C10. Type names are written in capitals, word by word** (`Icon Button`, `Toggle Box`, `Dropdown Selection`). The finder looks them up whatever their case. Reason: the backbone's one spelling; the older lowercase second word (`Icon button`) is moved.

### Shared templates (your 17:24 word on templating)

- **C11. Two shared option templates replace five that each served one verb**: `action.options` (save, run, open, leave, fail) and `action.options.after` (track, take a screenshot, the end steps with a reason). Each verb narrows the option slot to its own kind, so no verb takes another's options. Reason: the plan's rule that one template serves many words, and B57 (no action template belongs to one verb).
- **C12. `action.flag` is kept** with no word using it: a project can give a verb a fixed phrase of its own through it.

### New wordings for older forms (none decided by you)

- **C13. Run options before the name, the profile last:** `run "Checkout" passing the current context in the background using the "admin" Profile`. A profile is a thing a filter could describe further, so it comes last.
- **C14. `open a new Browser having "Device" set to "iPhone 13" as "Tokyo"`.** `with` after a thing reads as a filter, and `setting` is a value type.
- **C15. `take a screenshot of the "Total" Section reaching 10 pixels around it`.** A number right after the verb would be a count of times.
- **C16. The end step (locked 2026-12-03) in words that are not `end`:** `pass the test`, `fail the test with "why"`, `soft-fail the test`, `leave this flow`, `fail this flow`, `leave the "Checkout" Step`, `fail the "Checkout" Step because "why"`; `anyway`, `returning {{x}}` and `without cleanup` after them. `end` cannot be a verb (it would begin both `ends with` and a step). A named block's reason takes `because`, as `with` after a thing reads as a filter.
- **C17. Log levels are verbs:** `trace`, `debug`, `log`, `warn`, and `fail the step with "x"` for the error level. `log … as warn` cannot be read: `as` names.
- **C18. The options a Dropdown offers:** `ensure the "Color" Dropdown options equal "Red" and "Blue"` (all of them), `… options contain "Red"`, `… options do not contain "Purple"`.
- **C19. `under the hood, …` is an opener** (and `under the hood: …`). The backbone first left it out as a setting on the step; the Workbench and the steps use it as written (CS 27).
- **C20. Named selectors stay:** `the @ui.nameBox`, from a selectors file. A query written in a step does not (dropped 01:01); the examples that used one now define a type with it (`registerCategory('Red Button', { query: … })`).
- **C21. A loop over a stored list is `for all of {{orders}}:`** (`for any of`, `for none of`). The older `for every {{orders}}` and `for any orders` move to it.
- **C22. The comparison modifiers are the held adverbs:** `as written` is `literally`, `ignoring case` is `loosely` (held 13:00 and 00:40). A filter takes the adverb as `that loosely equals "x"`.
- **C23. Counts outside an action say their word:** `ensure exactly 3 Checkboxes are checked` (held 23:45). The migration adds `exactly`.
- **C24. `click at most 5 Buttons` stays refused** (held 23:36: counts other than a plain number are for checks). The lexicon browser test expected it to act; it now uses `every` and checks the refusal.
- **C25. In-chain tests move to filters:** `the Row with every Checkbox checked` is `the Row has no Checkbox that is not checked`; `any` is `a … that is`.
- **C26. `set "x" to "y"` on a saved name:** a name with a path (`users[role='admin'].status`) sets every match, as the older `set` did; a plain name is written clean (held 00:57). `overwrite` is dropped (00:53).
- **C27. Lists join by `and` or `or` without commas; parentheses group:** `none of ("Save" and "Delete")`, `ensure A is visible, or B is visible`. One of the five locked wordings this changes (the comma between checks, 14:59 on 2026-12-03): a check after a comma says its own `ensure`.
- **C28. `the "Save" Element` is anything called that** (the older `click "Save"`); a stored thing alone is its reference (`click {{b}}`).
- **C29. `the Item of …`, `the Parent of …` and `Group` are types** (the plan, 4.3), bound to the runner's item, parent and group levels.

### Keeping the runner's meaning

- **C30. The runner's own steps read the grammar too** (`ensure it is checked`, used to test a state). A check on `it` binds to the runner's target `it`; that was the cause of most browser failures after the switch.
- **C31. With no claim written, the last filter is the claim** (`ensure the Row containing "Done"`), as the locked grammar says.
- **C32. `displayed` stays apart from `visible`** (a type may give it its own meaning, G137); `read-only` is the runner's `readonly`.
- **C33. A count in an action takes the first that many found** (held 23:41); it goes to the lexicon, as the runner's quantity is exact.
- **C34. A how-many word in a place (`in every Row`) works per member,** so it stays with the lexicon.
- **C35. `save every /R-(\d+)/ Match in … as "ref"` is the runner's get,** which keeps a pattern's group, as the older `get "ref" matching …` did.
- **C36. One quantified slot per step** (`drag every Card to every Region` is refused, batch 28), checked for every verb.
- **C38. `accept the next Dialog with "Ava"` is refused** with the wording that answers a prompt (`answer "Ava" to the next Dialog`): read as written, `with "Ava"` would only describe the Dialog, and the answer would be lost without a word.
- **C39. `wait for the "Done" Text or 20 seconds`** reads and waits at most that long, quietly, as the older reader did.
- **C37. A test that presses and releases the mouse by hand runs before any drag:** after a drag, the browser's own mouse state leaves the release unseen. Not a grammar matter; noted for the runner.

### Fitting the rest of the project (17:24: templating and decoupling)

- **C40. `call` takes its own options template (`passing the current context`, `passing "x"`),** apart from the shared action options: the shared `with` would have made `call the "Checkout" Flow with …` read two ways.
- **C41. A run block writes its options first and the profile last (`using the "x" Profile`),** so the profile never swallows an option after it.
- **C42. `wait until X` is written `ensure X`:** a check already waits up to its time; the older `until X then wait for 1 second` looped for long, which is what the older line meant to avoid.
- **C43. A quoted text with an element state (`the "Save" Element is checked`) names an Element,** so the check is the runner's own and not a lexicon query on any Element.
- **C44. References are masked while the writer respells a line,** so `{{$default(a, "b")}}` keeps its comma and quotes (a nested quote is escaped).
- **C45. A line the lexicon runs alone (`click no Row #2`) is one piece,** as the older reader gave it, so the blocks open it as one row.
- **C46. The blocks open `if <claim>, <action>` as its members:** the grammar reads it as one group, the rows show the condition and the action as the older reader gave them, and the writer joins them back to the same line (tested). `until <claim> then <action>` on one line is a loop with a body; the blocks have no row for a group yet, so it is kept as typed.
- **C47. A joiner the person picks in a block (`and`, `then`) is kept** when the line is written; the writer's own joiner is used only where none was picked.
- **C48. The older quote styles become the held adverbs** (C22): `'x'` (any case) is `loosely`, `` `x` `` (exact) is `literally`, on values (`"{{hw}}" loosely equals "hello world"`), on an element's name (`the Button with a label that loosely equals "save draft"`) and on a Dropdown's options (`options loosely contain "red"`). `grammar.migrate` moves such a line even where the grammar reads it, because there `'x'` is now a typed value. A single-quoted path or shape (`every '**.email' Data`) is a typed value and stays as it is. Letters only (`~x~`) has no wording: it is listed, not guessed.
- **C49. Two loops on one line nest** (`for any of {{a}}, for any of {{b}}, click …`), as the grammar reads them; the older reader refused them ("one repeat per sentence").
- **C50. The older reader's rules the grammar did not have are kept in the binder:** a margin is never dropped (`equals "12.5" within '0.01'`), a value compared with a list (`"b" is "a" or "b" or "c"`) is the runner's list comparison, `in the "Bob" Browser` is the browser the step runs in (a browser of that name, or the one that user opened, which also answers the older `Bob's Browser`), and a colon after a flow run or a plain action is refused with the older messages.
- **C51. Messages for refused lines are the grammar's own** (`"and" cannot stand here`, with the fix offered), not the older reader's; the consumer tests that checked the older wording now check the grammar's.

### Provisional calls (grokbuild-1213, 2026-12-14)

Dan authorized these (board, 2026-12-14 04:48Z). Each follows a guiding principle. None changes a lock. He can overturn any of them.

- **C52. A limit joined with `or` ends quietly.** `until the "Never shown" Text is visible, or the Step duration is greater than 1 second then wait for 1 second` waits that out and does not throw. The safety limit, with no `or`, still throws (`repeat` with `max`). Principle 24, and the lock in `docs/design.md` ("Limits with `or` end a wait or a repeat quietly with true or false; with none, the default timeout fails"). The test had been checking the earlier rule that running out always throws.
- **C53. `resolved` is the grammar's word for that state.** The binder maps `is resolved` on a value to the runner's resolved check. The test keeps `ensure "{{subject}}" is resolved` and still expects `{{buyer}} is not filled`. The runner's failure text stays "is not filled", and "is fully resolved" when a filled value was required to be unresolved. The locked sentence in `docs/design.md` that says `fully resolved` is left as written. Principle 22: `resolved` is the one state definition. Principle 24: the grammar's word is the check.
- **C54. Two tenses, `is` and `was`.** `has appeared` and `has become` stay gone (held 21:21). The toast test no longer asks a toast that has already gone to be visible now, and the button that has been visible the whole time is `is visible` and `was visible`, not a failure. The past lookback stays (`was visible in the last 10 seconds`). Principle 24: the hold is the logic. Those two lines were the dropped tense written as the present.
- **C55. `if not (A or B)` is the other branch.** The 2026-12-03 test was `if not (the "Nope" Button is visible, or the "Gone" Text is visible)`. The move dropped `not`. The grammar refuses `not` in front of a check group (`not` stands after `is` or `does`, or in front of a filter). The same meaning, which the grammar already reads, is `if A, or B then …, else …`. The test uses that and still expects `neither` to be `none`. A false `or` of two checks is a false condition, not a failed ensure. Principle 24: at runtime only a real-world failure is an error. Principle 22: no new `not` is hard-coded around a group the grammar does not define.
- **C56. A lexicon check used as a condition is that check.** `"A-1" is not blank` holds, so the save runs. `"  " is not blank` does not, so the save is skipped. A broken check (an unknown state) is still an error. Principle 24 and C3: the reading is the logic. The runner had been sending the check to an element finder, which has nothing to find.
- **C57. Keep the five switched wordings** (C16, C17, C22, C27, and the attribute as a part in front). Principle 24: they are the one grammar now. Going back would be a second logic space. Provisional answer to question 1.
- **C58. Keep `because` for a named block's reason.** Principle 24: `with` after a thing is a filter, so the reason needs its own word. Provisional answer to question 2.
- **C59. Keep `reaching N pixels around it`.** Principle 24: a bare number after the verb would be a count of times. Provisional answer to question 3.
- **C60. Keep `having … set to …` for a new Browser.** Principle 24: `with` after a thing is a filter, and `setting` is a value type. Provisional answer to question 4.
- **C61. Keep `for all of {{orders}}:`.** Principle 24: that is the loop over stored data the grammar reads. Provisional answer to question 5.
- **C62. A compared value keeps its adverb and its margin.** `ensure "{{total}}" loosely equals "12.50" within '0.01'` is the runner's comparison (`compare: 'ignore-case'`, `margin: 0.01`), and it is written back the same way. `literally` is `exact`. The older single-quote form does not carry ignore-case (C22, C48): the Workbench's compare field is the adverb, and the margin field stays beside it. A margin with no adverb is unchanged (`equals "12.5" within '0.01'`). Letters only (`~x~`) still has no wording. Principle 24: the grammar already reads both words on one claim. Principle 22: ignore-case and the margin are the runner's own fields, not a second check. No template changed.
- **C63. A pointer path is the points of every batch.** The sampler takes at most 20 moves a second and sends them in batches (`src/watch/watch.ts`). One gesture on a busy machine is several batches, so the timeline test counts the points of every path batch. It still requires at least 3 points, and the flipbook pointer still requires length at least 3. The 20-a-second cap stays.
- **C64. Closing a window is done only when that window is gone.** `close the "Untitled - Notepad" Window` was succeeding when the name disappeared. That is what happens when Notepad closes a clean tab, switches to a restored tab that still has text, and asks "Do you want to save changes?": the window is still open. The session's own window (the top window of its snapshot) is closed only when no visible window is left in that snapshot. A second window in that snapshot is a prompt, and the close fails at once. A window inside another still uses the name. The runner does not answer `Don't save`. That button on the window dialog discards every unsaved tab in the one Notepad window. Principle 24: closed is the outcome, and a save prompt is a real-world interruption, not a success. Principle 22: the runner does not hard-code discarding a save.
- **C66. A minimized window is clicked where the control is after it is restored.** UI Automation can keep a button's old on-screen box after Minimize parks the window. Close then landed inside the restored window and missed the button, so the window stayed open until the step timed out. The driver treats a minimized window (or one parked off screen) as having no usable boxes and reads the control again after restoring it.
- **C67. `close the 1st "Name" Window` keeps the ordinal.** The sentence already parses the ordinal as `index`. The runner rebuilt the target without it, so every window of that name matched (`close the 1st "Calculator" Window` on the Calculator frame). The ordinal is now on that target, and the sentence is written back with it. The grammar already accepted the sentence, so this is not a new rule and `docs/research/grammar-changes-log.md` has no new line.
- **C68. Opening an app does not adopt another program's window, and closing does not close one.** After 3 seconds, a Store app's new window is the ApplicationFrameHost frame only. Any other new window, including a save dialog, is not the app. Close sends WindowPattern.Close only when the attached process is the program that was launched, or ApplicationFrameHost. A window found by mistake stays open. Principle 6 and the driver rule that a found window is not closed (C3).
- **C69. The snap head says when the window is parked, and how many controls can be acted on.** On a live Test App window, minimize left a few controls in the outline and the head did not say minimized. The window role is not part of the ordinary outline, and a parked window is hidden, so the agent cannot see the fact the driver already uses (C66). The head now includes `targets` (visible interactive controls) and, when the snapshot has a window, `window` (`normal`, `minimized`, or `maximized`). A minimized or maximized window also gets one outline line, so there is a ref. A browser page has no window field. Principle 6: the agent sees the window the way the driver does. Principle 23: the head is a projection of the snapshot, not a second capture. No grammar change.
- **C65. A Notepad test cleans up only the tab it made.** Windows 11 Notepad is one window, and it restores unsaved tabs. The typing test attaches when a window is already open (it does not launch, so session stop does not close it), opens its own tab with Control+N, and closes that tab with Control+W. `Don't save` is used only after that tab close, which is the cleanup the driver README already requires (Dan, 2026-12-05). The title-bar test closes the window only when the snapshot is one clean "Untitled - Notepad" with no modified tab (Dan's other option: start from a clean tab). A session that did launch Notepad closes it only when that snapshot has no unsaved tab; otherwise the host is stopped without WindowPattern.Close, because that close discards every unsaved tab.

## Questions for you, one at a time

Answered provisionally above (C57 to C61). Overturn any of them.

1. **The five locked wordings switched** (C16, C17, C22, C27, and `has the … attribute` to a part in front): keep them, or say which to go back to? Provisional: keep them (C57).
2. **`because` for a named block's reason** (C16): keep it, or another word? Provisional: keep `because` (C58).
3. **`reaching 10 pixels around it`** (C15): keep it, or another phrase? Provisional: keep it (C59).
4. **`having … set to …` for a new Browser** (C14): keep it? Provisional: keep it (C60).
5. **`for all of {{orders}}:`** (C21): keep it, or another wording for a loop over stored data? Provisional: keep it (C61).
