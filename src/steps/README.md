# steps

Reusable steps: `await pb('click the "Save" Button')`. The sentence is parsed with PlayBlocks' own grammar into a plan and run on Playwright locators inside one `test.step` titled with the sentence.

- The grammar is data: `VERBS` (every action, its words, slots and drivers), `CHECK_STATES`, `OPS` and `SAVE_TARGETS` in `grammar.ts`, served by the `phrases.schema` op. The Workbench phrase block builds its dropdowns from it, so it can only offer what the parser reads. Parsing is lossless: `writeSentence(actions, plan.raw, original)` writes unchanged phrases exactly as typed.
- Actions: navigate, go back/forward, reload, click (double, right), hover, enter, type, overwrite, clear, select (custom dropdowns and several options too), check, uncheck, press (key sequences, `N times`), scroll, drag, attach, wait (time, element, `up to`, loading), switch to / close tabs, accept or dismiss the next dialog, `in <element>,` (leading context, frames included), `run "flow" with "{{input}}"`, and save (`to the step|parent step|test|run`).
- Checks (`ensure` hard, `verify` soft): states and `not`, `exists`, text and value checks (`has text`, `contains`, `starts with`, `ends with`, `matches`), title and URL, value comparisons (`"{{n}}" is greater than 3`), counts (`the number of Rows ... is at least 2`), `there is no ...`, `the Dialog says ...`.
- Elements: the `describe` grammar (ordinals, states, `every`, text match modes, `where "<query>"`, `@named.selector`, relations), categories by roles, CSS or a query, frames.
- Actors: `Alice clicks ...` runs in Alice's own browser context; `I` is the test's page; `actingAs(key, fn)`. Actors come from `actors.yaml` or `defineActor`; logins are saved under `playblocks-results/.auth` and reused when their check passes.
- `pb.test(sentence)` returns true or false without failing. `locateQuery(query)` and `locatePicture(page, query)` give Playwright locators for queries.
- Human mode (default) uses real input and reveals collapsed content first; full mode (`use: { playblocksMode: 'full' }`) fills values directly and can reach hidden elements.
- `defineStep(/pattern/, fn, { override? })` adds project sentences; a pattern that also matches a built-in step is an error unless `override` is set.
- CLI: `playblocks parse "<sentence>"`, `playblocks phrases`, `playblocks phrases.schema`.
