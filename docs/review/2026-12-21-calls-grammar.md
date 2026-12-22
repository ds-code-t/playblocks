# The judgment calls on the grammar, reviewed

Chat `research-calls-grammar-1221`, 2026-12-21. It reviews the calls in `docs/open-items.md`, "The logic and the grammar engine", of the builds of phases 1, 3a to 3e, 6a and 6c and of steps 1a and 3g (the design steps 6a and 6c are not in it). The lines were run on main at `847c723`, and the questionable ones again at `0284127` (step 3h built; all still there), on Linux with the installed Chrome, by scripts kept outside the repository: sentences on pages of this chat's own, and the operations in a scratch project. Where a line below says "read", the code was read and not run. Nothing but this page changed.

## In short

Three things matter most:

- **Order words give wrong answers.** `ensure "90 seconds" is greater than "2 minutes"` passes. Two dates of one year compare as equal, two times of one hour too, and `between`, `before` and `after` between values never run (1 to 4). Step 6a.1, being built now, is where the fix belongs.
- **A name that finds nothing passes a check** in several ways: `{{gone}} does not contain "error"`, `{{gone}} is false` (5, 6).
- **An error says a thing is not there when it is:** `click the disabled "Save" Button` says no Button is called "Save", and an unknown type is not called unknown (7 to 9).

Which step takes them: 1 to 4 step 6a.1; 14 and 15 step 3l; 17 step 3m; 19 steps 5b and 6a.5; 20 step 6b-2. No step holds 5 to 13, 16, 18, 21 and 22. Most of these (5 to 11, 13, 18, 22 and the first point of "Seen on the way") are about what a line refuses and what its error says, and fit one step: `src/lexicon/evaluate.ts`, `src/steps/bind.ts`, `checks.ts`, `finder.ts`, `hints.ts` and `run.ts`, `src/snapshot/query.ts`, `src/backbone/write.ts` and `ops.ts`. Two change the words or a principle, so they are Dan's to look at: 12 (four state words go) and 16 (who may make a plural).

## Questionable, most doubtful first

1. **Phase 1, "What a written value carries", and phase 6a step 2, one function compares two values.** The reader lets `"90 seconds"` and `"2026-02-01"` be ordered since each is wholly a duration or a date; the runner (`orderHolds` in `src/lexicon/evaluate.ts`) then takes the first ordered type in its list that reads something in both, and that is `number`, which takes the first number in any text. So `ensure "90 seconds" is greater than "2 minutes"` passes (90 and 2), also with `{{sec}}` on the left and on the text of a page; `ensure "2026-02-01" is greater than "2026-01-01"` fails and `ensure "2026-02-01" is at least "2026-03-01"` passes (2026 and 2026); `ensure "10:15" is at least "10:45"` passes; `ensure "€5" is greater than "$3"` passes. With the type named (`duration`, `date`, `time`) the answers are right. Against "never takes the first fit". *Change:* the runner uses the type the reader found, the one both sides are wholly written as, and refuses several or none (step 6a.1's design says so); a test holds these lines. The older calls' page (`docs/review/2026-12-21-calls-older.md`) meets the same rule in `about`.
2. **Phase 1, `between` needs `orderable` between two values.** It reads and never runs: `ensure "5" is between 1 and 10`, and so the word's own example (`ensure the "Total" Text is between 10 and 20`), fails with `"between" does not compare values`. The refusal of `ensure "x" is between "a" and "b"` advises `alphabetically between`, which the reader refuses, and that refusal advises `is alphabetically it between`. Against principle 24. *Change:* step 6a.1 gives it its meaning, and a test runs every comparing word's example, not only reads it.
3. **Phase 3b, `the Link after "Billing"` compares the two as values in order.** It does not: it reads and fails with `"after" does not compare values`, as `ensure "2026-01-02" date is after "2026-01-01" date` does. *Change:* until step 6a.1 gives `before` and `after` dates, refuse them with a value when the line is read, naming `after the "Billing" Element`.
4. **Phase 6a step 2, two values compare as numbers first.** `ensure "02134" equals "2134"` passes (a zip code, an account number), and the same word on a page goes by another rule: `ensure "7" equals "7.0"` passes and `ensure the "7" Text equals "7.0"` fails. Step 6a's design says two texts compare as texts. *Change:* step 6a.1 builds that, and this call is deleted with it.
5. **Step 3g, a comparing word held against a reference that finds nothing is refused.** Only on its right. On its left the check passes: `ensure "{{gone}}" does not contain "error"` and `ensure {{gone}} does not equal "x"` hold when nothing saved `gone`, so a misspelt name is a passing test; the ones that fail say `null starts with "x"`. *Change:* refuse it on both sides, naming the reference; `is empty`, `is blank` and `is resolved` stay what one may ask of nothing.
6. **Step 3g, a reference that finds nothing is false.** `ensure {{gone}} is false`, `is falsy` and `is not true` pass, so a misspelt `{{isBlocked}}` passes. Against "never guess". *Change:* a check of truth on nothing is refused as a comparing word is; `$default(x, false)` says it on purpose. A condition (`if {{gone}} then …`) may stay false.
7. **Phase 6c step 3, what an error says of a thing not found.** The error blames the name where a filter emptied the set: with an enabled "Save" on the page, `click the disabled "Save" Button` says `no Button is called "Save"`, and `click the 2nd "Save" Button` and `click the "Save" Button in the "Orders" Table` say `nothing of that type is on it now`, or offer a name close to it and add `Nothing on the page is named "Save"`; a live session does the same. `docs/principles.md` says the error names the filter that emptied it. *Change:* find the thing with its filters taken off one at a time and name the one that emptied it ("Save" is there, and is not disabled); one function for the page, the checks and the snapshot's queries.
8. **Step 1a, a name no definition has reads as the fallback type.** With a Button "Go" on the page, `click the "Go" Chekbox` says `Nothing on the page is named "Go"`, and offers "1" and "2" as close to it. *Change:* when another type has the name, say so (`"Go" is a Button; Chekbox is no type: is it Checkbox?`); the close names leave out a name that equals the one asked for, which is why it is not told.
9. **Step 1a, a refusal's near words are of the unknown's kind.** Not when a word needs a tag: `enter "x" into the "Name" Textbx`, `select "Red" from the "A" Dropdwn` and `ensure the "Save" Buton is checked` are refused with `"enter" needs the tag typeable, which the Textbx type does not carry`, no word that `Textbx` is no type and none of `Textbox`. Most verbs need a tag, so this is the usual way to meet a misspelt type. *Change:* the refusal says it first: `no type is called "Textbx" (is it "Textbox"?)`.
10. **Phase 6a step 1, a word whose object says what it does is told by the binder's fields.** For a Dialog the name is dropped without a word: `dismiss the "Unsaved" Dialog` and `accept the "Unsaved" Dialog` become the answer to the browser's own dialog and fail with `no dialog opened to dismiss` while the page's dialog of that name is open; `close the "Unsaved" Dialog` works on it. *Change:* a Dialog with a name or a filter is the thing on the page; only `the Dialog` alone is the browser's.
11. **Phase 6c step 2, the writer takes the form that agrees.** Not after `that`: any edit of `click the "A" Links that are displayed` writes `Links that is displayed`, and `the Rows that contain "x"` becomes `the Rows that contains "x"`. A line nobody edited keeps its words. *Change:* a claim in a description agrees with its noun; the writer's test takes a plural with `that`.
12. **Phase 1, the states and their opposites.** `hidden` and `invisible` are one rule, and since step 3g so are `true` and `truthy`, `false` and `falsy`. `visible` and `displayed` are one too unless `autoScroll` is off, though their explanations always differ (`visible`: "in the viewport"): `ensure the "Footer" Text is visible` passes for a text 4,000 pixels below the window. With `autoScroll: false` a Button out of the window is neither `visible` nor `invisible`, so that pair is no pair. Against "a second word in the same position is a duplicate and goes". *Change:* one pair, `visible` and `hidden`, each always the reverse of the other, with the explanation saying what it does; `true` and `false`; the other four go.
13. **Phase 1, "Refuse, not hint": every way in refuses alike.** `grammar.read` does not: `ensure "Bob" is greater than "Al"` reads there and is refused by `parse`, `check` and `sentence.read`; `click the "Go" Chekbox` is refused there and read by the others. It reads with the shipped grammar alone also inside a project, though `guide/writing.md` sends agents to it. *Change:* in a project it reads with the grammar in force; `--definitions` stays for trying a file.
14. **Phase 1, a state nothing says how to tell is still a word, and the step fails saying so.** Only the plain check fails: with a project's `archived` and no meaning, `ensure the "Save" Button is not archived` passes and `click the archived Button` says no Button was found. Step 3l refuses it when read; the call's last sentence goes with it.
15. **Phase 3e, a project's own adverb tagged `path` goes straight.** `diagonally hover over the "Settings" Menu Item` moves in a straight line and says nothing: a word with no meaning that is accepted, as in 14. The call left its motion to phase 6, which is built. *Change:* step 3l refuses a path adverb with no motion too, or a project's word says which shipped path it is like (`like: horizontally`).
16. **Phase 3e, a saved type is given a plural when none is typed.** `categories.set "Moose" css=.m` saves `mooses` and does not say it guessed; `docs/principles.md` says a plural that is not declared is never inferred, while the shipped types leave out every plural the rules make. *Change:* the principle says what is built (the rules make a plural, an irregular one is declared), and the reply names a plural it made.
17. **Phase 3e, a type whose name another has is not put in force, and the one before stays.** `categories.set Select css=.sel` is refused, and the type stays in the file: after it every `parse` in the project fails with that message. Step 3m puts the file back; the call holds after it.
18. **Phase 3c, a space just inside a brace is plain text.** Bare, `log {{ a }}` is refused with a good message; in quotes, `enter "{{ name }}" into the "Name" Textbox` types the braces, and `template.check`, `check` and `hints` say nothing. Plain is right for a data file. *Change:* a hint on a step's text: "is this `{{name}}`?".
19. **Phase 6a step 3, the runner's lists are questions to the word.** What a word gives is asked by the text of its explanation (`givesShape(a) === 'nothing: it waits'` in `src/steps/grammar.ts`; read), so rewording an explanation changes what a step does; and `actsInApp` in `src/steps/run.ts` is still a list of words (step 5b). *Change:* what a word gives is a kind in its definition, with the explanation beside it (step 6a.5).
20. **Step 1a, `as "name"` on a step that finds no thing is refused.** Holds as run, and refuses the very line held call 16 and step 6b's design give a meaning (`run "Checkout" as "checkout"`). *Change:* none now; step 6b-2 deletes the call.
21. **Phase 3b, the dashboard's search reads through the one reader.** It reads, then drops the filters: `xref 'the second "View" Button'`, which the grammar refuses, answers ok with nothing (step 3f's finding 8, in no step of the plan). *Change:* refuse what the reader refuses, and say which filter the records cannot answer.
22. **Phase 3b, one reader of a thing: a query takes a count and drops it.** `select page.html 'exactly 2 Buttons'`, and an agent's `find 'exactly 1 Button'`, give all three Buttons of a page with three, and no warning. *Change:* a count a query cannot hold is refused, as the other things a description cannot say are.

## Overtaken: the lead can delete these, or the part named

- **Step 1a, `hidden` and `invisible` with nothing found:** the same decision is written under "Decided by the lead"; one of the two goes. It holds as run, and has a cost worth a line: `ensure the "Spiner" Image is hidden` and `ensure the "Save" Buton is hidden` pass on a misspelt name, so a check that holds because nothing was found should say so in the step's record.
- **Phase 1, "The grammar's types come from their definitions":** said again, more fully, by phase 3e's first call.
- **Phase 1, "The examples that used a word on a type without its tag":** a list of edits made; every example is read by the proof, and nothing is left to decide.
- **Phase 1, "Element is judged like any type", its second half:** it answers a finding of a page that is gone. `Element` carries only `placed`, as "Which types carry which tag" says.
- **Phase 3a, the guard, "typing those as bound is the one runner's (phase 6)":** phase 6 is built and did not do it; `Plan` alone carries the mark (read). The sentence goes, or becomes an open item.
- **Phase 3a, records, "schema 9", and phase 6c step 3, "schema 10":** the dashboard's index is at schema 11.
- **Phase 3a, a verb with no meaning:** refused as written, but where a project's verb gets its meaning is said three ways: the refusal says "a code line in its test", the phase 6 design says the project's blocks folder (not built), step 6c's design says its `way`. The last stands; the other two go.
- **Phase 3d, "What `pb.test` reads … `asClaim`", and `asClaim` in "Where the cut goes":** phase 6a step 3 replaced it with `readClaim` in `src/steps/grammar.ts`.
- **Phase 3d, "In lane C's file":** a note on who changed what; `profileRows` asks the reader.
- **Phase 3e, "A motion of its own belongs to the one runner (phase 6)":** see 15.
- **Phase 6a step 2, "two different adverbs on one comparison go to the lexicon's check":** no line can hold two: every place tried for a second adverb is refused by the reader.
- **When their step is built:** `identifier` read as an id and matched as a name (step 3g; step 6a.2 puts `name` in its place), the value types that read something off a thing (phase 1; step 6a.2 makes them members), `has an "…" error` (step 3g; step 6a.2), numbers first (4; step 6a.1), `as "name"` (20; step 6b-2), `{{step: …}}` never pins the step layer (phase 3c; step 6b-1 changes what the layers are).

## Holds as written

**Step 3g**
- The words round a reference are kept: `"{{sign}}99"` finds the Cell `$99`, `"{{t}}"` alone gives the value.
- A wrapper names every hook: with `isType` taken out of `withData`, the type check fails and names it.
- `ensure` and `if` agree on every value tried: true, false, `"false"`, `no`, `off`, 0, 1, a blank and an empty text, an empty list, a word (nothing saved: 6).
- `error`, `warning` and `info` are the words of the field's markers; a field marked invalid with no words `has an error` and its `error` is empty.

**Step 1a**
- The in-chain wording: on three Rows, `with every checked Checkbox`, `with no unchecked Checkbox` and `with at least 1 Checkbox and with no unchecked Checkbox` find what the guide says.
- A mode word's meaning: a project's `check` with `soft` gives the check its own way of failing; with no meaning it is refused, saying what to write.
- `it` and `them` after a check: a count, `every`, `any`, a state and a condition each hand on the Checkboxes they held for; a check that finds none leaves nothing.
- The hint kind `spelling` is gone, and `hints` asks about `Chekbox`.
- One edit distance, and `COPIES_TO_MOVE` is empty. How near counts as close is still written by each caller: for a name of two letters the page's names two letters away count (8).

**Phase 6a**
- Step 1: `else if` is an `else` holding a condition; a kept Clip's check is soft under `verify`; `wait for the Download` says so; a type's own way is looked up under `dismiss`; a click needs the level `isolated`, the Clock `page`, the network `anything`.
- Step 2: `loosely`, `alphabetically` and a pattern each stay as the word read; an attribute compares `precisely` with no adverb; `matches` is no word.
- Step 3: `operates` and `runs` are carried by the words listed; an inert Button refuses a click, naming why (a hover on it only times out); with auto-scroll off `click`, `hover over`, `move the mouse` and `press the mouse on` refuse a thing out of view; `try User Alice clicks …` is refused; a claim is read with `ensure` in front; `onlyIf` is nowhere.

**Phase 6c**
- Step 1: `parse` cuts the line as the reading does and has no `--raw`; `--verbose` holds the reading.
- Step 2: all 89 sentence forms come back from their templates with the same plan; `a` and `an`, `1 second`, an actor's form and `Textbox` for `Text Box` are written as said (after `that`: 11).
- Step 3: messages quote the step in the grammar's wording, and a thing by its label (`Button "Save" #2`); the case-only match is offered (the cause it gives: 7); on a live session `click the "Go" Button, then click the Button after it` looks after the Button of the step before.

**Phase 3e**
- The types are read from their definitions, a project's own plural too (`Geese`).
- One name is one definition: `Select` for a type and `Dropdowns` for a plural are refused, naming both (the file left behind: 17).
- Word forms: `Radios`, `overlapping`, `goes back` after an actor; the dictionary only guesses.
- The sentence blocks follow the catalog, and `sb_other` is on no menu (read; `npm run check` holds it).
- A state taken out takes what rests on it (read, with its test).
- A mouse path is its adverb everywhere; `sideways` is refused as a type's `mousePath`, naming the three choices; `MousePath` is a string declared once.

**Phase 3b**
- A type's variants are matched, never named. The wording is off: `Dropdown_multiselect` is not refused, it reads as a type of that name and finds nothing, as any misspelt type does.
- The grammar reaches the modules below through one slot; `AND`, `OR`, `NOT` and `>>` read around descriptions the grammar reads.
- `near "Email"` is refused by a step and by a query (its other half: 3).
- The forms only the old reader took are refused (`second`, `within`, `next to`); none of the refusals names the word that stands there now.
- The quotes are named once.

**Phase 1**
- A tag is a thing's or a value's; which types carry which tag, and which words need which, are as listed (nine lists compared with `grammar.tags` by a script, the rest by eye).
- The value types that read something off a thing carry `view`; `number is longer than` is refused.
- The roots; a word's facts, and no tag's explanation names a word now.
- One table of 41 states for page and snapshot, and what a snapshot notes: an `unchecked` Row that says nothing of a tick is not `unchecked`, and is `not checked`.
- `not` before a state is kept as written; a type's misspelt state is refused as it loads; a verb's need is asked of the thing it acts on (`clear the Browser "token" cookie` reads).

**Phase 3a**
- One message, `cannot read "<line>": <reason>`, from `pb`, `parse`, `check` and a query alike; `parse`, `check` and `sentence.read` refuse the same lines.
- The builder makes functions only; the examples stand as described (read).
- A flow's `ledger` option records from `src/steps/ledger.ts` (read; what it writes in clear is step 3h's), and `reserveDesktop` is nowhere.

**Phase 3d**
- `check` reads a step in backticks, after an `if`, inside `Promise.all`, in a `const` and in a `pb.test`, and none in a comment or a string; a sentence put together when it runs is left alone.
- A file that is not TypeScript gets one problem that names the line.
- The scope comes from the calls; the guard on a second finder, the upgrade check, markdown and code held as text are held by `src/spec-steps/reader.test.ts` and `npm run check`.

**Phase 3c**
- One reader in `src/template/reference.ts`; a nested and a quoted reference written bare read whole. A non-breaking space inside a reference is refused by `template.check` with the one message, but a step that runs with one (`log "{{a b}}"`) fails saying nothing saved the value, not naming the space.
- `[[text]]` is plain text; the kinds and options are served with the reader (read); `npm run check:references` passes.

## Seen on the way

- **Two claims joined by `and that` after a part never work.** `click the Button with an "id" attribute that contains "a" and that contains "b"` reads, its plan keeps neither claim, and it finds nothing whatever the page holds; with `identifier`, `value` or `label` it fails with `"is a identifier" cannot be asked`. `src/steps/bind.ts` takes a part's claim only when there is one.
- **`ensure the Button is visible` passes with four Buttons on the page,** while `click the Button` stops on them. The lead's decision says `the` takes exactly one.
- **Shipped examples that cannot run** (249 of the words' own examples, those that neither leave the page nor wait, were run once on a small page): `between` (2); the eight save options written `save the Cells keeping numbers only as "amounts"`, which stop on any table with `4 elements match Cell` where `save every Cell …` works; `for every date Match in "{{email}}":`, which fails on a sentence the runner writes for itself (`cannot read "get date Match in …"`). A test that runs each example, as held call 25 asks, would find the next one.
- `save the "Zed" Cell text as "z"` with no such Cell says `the phrase before returned nothing to save`; without `text` it says no Cell is called "Zed".
- `npx playblocks check <a folder>` fails with `E_INTERNAL`, `EISDIR`.
- `"$1,200"` is not read as money by the reader, so `ensure "$1,200" is greater than "$300"` is refused and advises `alphabetically`.

## Not run here

Anything on Windows or a desktop (the desktop scan, the drivers' mouse paths), the Workbench's own pages (the picker, the builder, the drawn blocks), the whenever block's row and its line, the closed-root finder, and the upgrade check. Their unit tests are in `npm run check`, which passes.
