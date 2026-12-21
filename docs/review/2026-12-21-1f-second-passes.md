# Step 1f: the second passes of steps 1a and 1b, and of phases 1, 2, 3, 6a, 6c and 8

Chat `pass-1f-1221`, 2026-12-21. This chat built none of what it checks. It proves the removals the lines under "Second pass" in `docs/open-items.md` list, by running the program as each line says (held call 57), and changes nothing but this page.

The tree under test is main at `7b7808c`, on Linux with the installed Chrome (Chrome for Testing 158), Node 22.23. Each put-back was made in the clone, checked, and taken out again with the file restored from a copy; `git status` was clean after each. The demo project ran from a copy of `examples/consumer` built as `freshProject` builds one (the built package copied into its `node_modules`).

## The answer in short

| Line under "Second pass" | Result |
| --- | --- |
| Step 1a, `IF_IT_FAILS` gone | Clean when run; two leftovers found by reading (findings 1 and 2) |
| Step 1a, the `new` tense gone | Clean |
| Step 1a, the hint kind `spelling` gone | Clean as written; a misspelt type name is now silent in `hints` and `check` (finding 3) |
| Step 1a, the binder reads the reader's `unknown` | Clean; the guard is narrower than the line says (finding 4) |
| Step 1a, one edit distance | Clean |
| Step 1b, an app's flows by their file | Clean |
| Step 1b, the pill blocks and folding | Clean |
| Step 1b, the style at rest is not called Text | Clean; one small second list (finding 5) |
| Step 1b, the block lists in `look.js` | Clean |
| Step 1b, the settings' own edit distance | Clean |
| Step 1b, a Workbench run's density | Clean |

The other lines of step 1f (phases 1, 2a to 2d, 3a to 3e, 6a, 6c and 8) follow below as this chat reaches them.

## Findings, most important first

### 1. `parse` leaves out what a line's failure does

`npx playblocks parse 'check click the "Save" Button'`, with the project's `check` meaning `soft`, answers with the actions and the phrases only. The plan's `ifItFails` is not in the reply; `--verbose` shows `"ifItFails": "soft"`. The same for `verify click …` and `try click …`. The short reply (`readableActions` in `src/steps/ops.ts`) keeps a plan's `actions` and drops every other field of the plan, so an agent reading `parse` cannot see that a line will not stop the test. A check's own `ifItFails` (on its action) is kept.

### 2. A parameter's description still names the `{ soft }` meaning

`profile.grammar`'s `value` says `meaning: { like } | { soft } | { atLeast, atMost }` (`src/steps/ops.ts`, the operation `profile.grammar`). Run as it says, `profile.grammar Strict --action meaning --key mode:verify --value '{"soft":true}'` is refused: `a meaning does not take soft (like, ifItFails, atLeast, atMost, shows, type, variant, holds)`. The description is a second, hand-written list of a meaning's parts, and it is out of date; the refusal's list is the one the program keeps.

The comment in `src/workbench/site/blocks.js` that names the library's `IF_IT_FAILS` is already under "Bugs".

### 3. A misspelt type name gets no hint and passes `check`

`npx playblocks hints 'click the "Go" Chekbox'` gives no hint, and `npx playblocks check` passes a spec that holds the line. `npx playblocks grammar.read 'click the "Go" Chekbox'` refuses it: `"Chekbox" is not a known name`, `tryThis: click the "Go" Checkbox`. The two disagree because the step engine reads a run of capitalised words no definition names as a type of its own (`openNames`, the fallback `Custom *`, `custom: true` in the plan), while `grammar.read` reads with the shipped grammar alone (`engineOf` in `src/backbone/ops.ts`). With the hint kind `spelling` gone, the reader's "did you mean" reaches a person only through `grammar.read`; a typo in a type's name is found at run time, as a custom type that matches nothing.

For Dan: should `hints` (and so the Workbench and `check`) say "is this `Checkbox`?" when a capitalised name is not a type of the project but is close to one? It would be a hint, not a refusal, so a project's own type registered at run time still reads.

A smaller point beside it: `hints --off spelling` and `hints --off nonsense` are taken without a word; an unknown hint kind is not named.

### 4. A guard that is narrower than its line

Step 1a's line on the binder says the refusal test "fails on a scratch copy where the binder takes the word from the message again". It fails for the old pattern (`/^"([a-z][\w-]*)" is not a known word$/`). A pattern on the message that takes words and names alike (`/"([^"]+)" is not a known/`) passes it: the message carries the word as the reader states it, so the test cannot tell where the binder took it from. The search (no `is not a known` in `src/steps/bind.ts`) is the guard that holds.

### 5. The two views a test opens in are listed twice

The Workbench preference `firstView` takes `blocks` or `reading`: the operation's `enum` in `src/workbench/ops.ts`, and again by hand in `src/workbench/site/shell.js` (the two checks of a stored value and the menu's two options). The page-words check does not see a pair of words compared one at a time. Small, but the kind of second copy principle 25 rules out.

## Each line, as run

### Step 1a, `IF_IT_FAILS` gone

- Search over `src`, `guide`, `examples` and `docs` (bar `docs/review`, `docs/board` and the Workbench's own Part in `src/workbench/structures.ts`): `IF_IT_FAILS` only in the `blocks.js` comment already under "Bugs"; no meaning kind `acting`; a `{ soft }` meaning only in the description of finding 2. `isCheck` (`src/steps/grammar.ts`) asks whether the action's word is `ensure` or `verify`, the check verbs; `softly` and `isSoft` ask the soft zone. None asks a word whether it is soft.
- In the demo copy with `grammar.json` adding `{ "key": "check", "kind": "mode" }` and `"mode:check": { "ifItFails": "soft" }`: `parse 'check click the "Save" Button' --verbose` gives `ifItFails: "soft"` (the short reply does not: finding 1); `check the "Missing thing" Text is visible` in a test is a soft failure in its record (`soft-failure` event) and the next step, `log "after the check"`, runs. With the meaning taken out, `parse` refuses the line: `` `check` has no meaning in this profile``. `phrases.schema` lists `ifItFails` with `ensure`, `verify` and `try`.
- A profile `Strict` whose `grammar.json` holds `"mode:verify": { "ifItFails": "stop" }`, switched on with `profile('Strict')`: `verify the "Missing thing" Text is visible` stops that test there (the next `log` never runs, no soft failure); the same line in another test of the same file is soft and the test goes on.

### Step 1a, the `new` tense gone

- Search: no `tense: 'new'`, `has appeared` or `has become` outside `docs/review` and the line itself.
- Guard: `tense: 'new'` written into the binder's past check (`src/steps/bind.ts`) fails `npx tsc --noEmit -p .` with `TS2322: Type '"new"' is not assignable to type '"past"'`.
- `parse 'ensure the "Saved" Toast was visible'` gives `tense: "past"`; `… has appeared` is refused (`"appeared" is not a known word`). `node --test src/steps/levels.test.ts`: 2 of 2. `node --test src/watch/feed.e2e.ts` after `npm run build`: its first test gets past both past checks and fails later, at `Symbol(playblocks.refs)` on the page's window, which is step 1c's open item; the other three pass. The demo's S52 passes.

### Step 1a, the hint kind `spelling` gone

- Search: no hint `spelling` and no `closest` in the lexicon (the two `closest` in `src/lexicon` are about colour names).
- `hints --kinds` lists seven kinds and no `spelling`; `hints 'click the "Go" Chekbox' --off spelling` gives no hint (finding 3 says why there is none at all); `grammar.read 'clik the "Save" Button'` answers `tryThis: click the "Save" Button`.

### Step 1a, the binder reads the reader's `unknown`

- Search: no pattern on a reader's message in `src/steps/bind.ts`.
- `parse 'ensure the "Save" Button is chekd'` names `check`, `checks` and `checked`. The test `refusal names` passes; on a scratch copy with the old pattern back it fails (finding 4 for a wider pattern).

### Step 1a, one edit distance

- Guard: the loop's comparison (`a[i - 1] === b[j - 1]`) put back in `src/steps/bind.ts`, then in `src/settings/settings.ts`, each fails `npm run check:boundaries`, naming the registry. `COPIES_TO_MOVE` is empty.
- Search: every distance in `src` calls `editDistance` from `src/registry/distance.ts` (the steps' runner, the snapshot query, the backbone's lookup and engine, the settings, the registry).
- `npx playblocks snapp`: `did you mean snap?`; `grammar.read 'clik the "Save" Button'` offers `click …`; `grammar.lookup clikc` lists `click` among the near words; on a live session on the demo's kitchen page, `step 'click the "Sav" Button'` fails `nothing matches Button "Sav"` and offers `Pay`, the page's nearest button (the page has no Save).

### Step 1b, an app's flows by their file

- Guard: `loadApp` in `src/steps/appfolders.ts` taking the flow names that are new after the import fails `node --test src/steps/appfolders.test.ts` (expected `qa-user`).
- Search: `flowNames()` is read only for the candidates of a refusal (`src/steps/flow.ts`); nothing compares it before and after an import.
- In the demo copy, S26 and S55 pass (12 tests), `a save to the test inside a flow reaches the test` among them.

### Step 1b, the pill blocks and folding

- Guard: `setOutput(true, 'Pill')` in a page script, and `pb-folded` in one, each fail `node --test src/workbench/structures.test.ts`.
- Search: no `pb_pill`, `pb_pos`, `pb_reach`, `foldOrUnfold`, `pbEditPill` or `pbCheckPill` in `src` or `guide`. `src/workbench/foldlook.e2e.ts` is the view's own folding (a piece folds to a pill on a double-click, the file unchanged), not folding steps into a value.
- `node --test src/workbench/surfacesnap.test.ts src/workbench/wbguide.test.ts`: 11 of 11. `src/workbench/valuestyles.e2e.ts` (the value picker opens on a reference chip and writes into the value) and `foldlook.e2e.ts` pass.

### Step 1b, the style at rest is not called Text

- `node --test src/workbench/tutorial.test.ts`: 9 of 9. `src/workbench/look.e2e.ts` passes (a test opens in Blocks).
- Search: no `look-text`, `pb-view-text` or `view.text` in `src` or `guide`; `firstView` takes `blocks` or `reading` (finding 5).

### Step 1b, the block lists in `look.js`

- Guard: `const LOOPS = ['pb_loop', 'pb_repeat'];` in `src/workbench/site/look.js` fails `npm run check:page-words`; `runsAgain` taken off the repeat's row fails `node --test src/workbench/structures.test.ts`.
- In the Workbench, driven by a scratch Playwright script: a step inside `repeat(3, …)` carries `data-region="loop"`, the step after the repeat none, and a flow's step none. (`look.js` still compares one block type by name, `holder.type === 'pb_if'`, for the if and else regions.)

### Step 1b, the settings' own edit distance

- Guard: see one edit distance above. `PLAYBLOCKS_TIMELIN=dense npx playblocks settings.show` warns `PLAYBLOCKS_TIMELIN is not a PlayBlocks setting or variable, so it is ignored; did you mean PLAYBLOCKS_TIMELINE?`.

### Step 1b, a Workbench run's density

- `node --test src/settings/settings.test.ts`: 17 of 17. `src/records/records.e2e.ts`, `a Workbench run of one test keeps a dense timeline, a run of several a light one`, passes. It sets `PLAYBLOCKS_RUN_KIND=workbench` as the Workbench's run does (`src/config/ops.ts`); the Workbench's Run button itself was not clicked.
