# The bugs audit: every line under "Bugs" and "Waits on a design", run on main

Chat `research-bugs-audit-1221`, 2026-12-21. This chat fixes nothing and changes nothing but this page. It runs each line on the latest main and says whether it is still there, with the shortest way to show it, or fixed, and by which commit.

The tree under test is main at `6824b5d` (17:04), built, on Linux with the installed Chrome, Node 22.24, two cores, beside other work. Tests ran in scratch projects made as `freshProject` makes one, each line in a test of its own page. Nothing ran on Windows. The builders of 3b, 3e, 3h, 3m, 3o, 3p, 4c and 6a.1 are at work now, so a line below may be fixed by the time it is read.

This page is filled as it goes: what is not in it yet was not run yet.

## Still there, most serious first

### Secrets in clear text

| Bug | The shortest way to show it | Step |
| --- | --- | --- |
| A kept secret goes to the ledger in clear, by `recordInLedger` and by a flow's `ledger` option, and publishing copies the file | `recordInLedger('svc', resolve('{{secret:CARD}}'))`, or a flow with `{ ledger: 'svc' }` whose error names it: the value stands in `.playblocks/ledger/runs/<launch>.jsonl` | 3h |
| A value read as a type is typed as written, so `mask` hides nothing | `enter "Hw9-word" mask into the "Note" Textbox`: 22 times in `record.json`, 84 in the project library, and in a picture's file name. `lowercase` and `uppercase` type the text unchanged | 3h |
| A page that answers late leaves a typed secret's beginnings | An `input` listener that shows `found for …` after 150 ms: 9 beginnings in `log.jsonl`, 9 in `record.json`, 18 in the library, in a passing test | 3o |
| A masked value whose phrase is never reached stands in clear | `if the "Nope" Button is visible, enter {{$mask("Hs3")}} into …`, a passing test: 8 times in `record.json`, 42 in the library, once in `history.db` | 3o |
| A masked number stays in the resolve event | `enter {{$mask(48151623)}} into …`: once in `record.json`, 3 times in the library | 3o |
| The test's own folder holds the sentence, and pictures are named for it | `enter {{$mask("Hp5")}} into …`: 8 times in `watch.ndjson`, and `after-enter-mask-Hp5-….png`. A heading that shows a `{{secret:…}}` gives `appeared-heading-Hello-<the whole secret>-….png` | 3o |
| `diagnosis.md` of a failing test holds it | `enter {{$mask("Hf6")}} into the "Missing" Textbox`: twice | 3o |
| Playwright's own report, `.playblocks/last-run.json`, holds all of these | Each of the tests above leaves its value there, 1 to 8 times | **in no step** |

### Steps that do the wrong thing, or pass when they should not

| Bug | The shortest way to show it | Step |
| --- | --- | --- |
| `next` presses every one after | Four buttons, `click the "Two" Button, then click the next Button`: Three and Four are both clicked | 3h |
| `before` and `after` go by depth | A button inside three `div`s, then one beside them: `ensure the "Deep" Button is after the "Shallow" Button` passes, and `is before` fails | 3m |
| An adverb with no meaning is dropped | `blindly` in `grammar.json` and nothing more: `ensure "a" blindly equals "a"` passes | 3l |
| `is not <a state nothing tells>` passes | `archived` in `grammar.json` and nothing more: `ensure the "One" Button is not archived` passes | 3l |
| `"{{x}}" is resolved` passes when nothing saved `x` | `ensure "{{neverSaved}}" is resolved` | 3h |
| Two texts compare as numbers | `ensure "02134" is "2134"` passes | 6a.1 |
| A conversion that fails keeps the text and says nothing | `save "nope" email as "z"`; the same for `zip-code`, `phone`, `url`, `uuid`, `address`, `path`, `number` (`"abc"`) and `date` (`"2026-02-30"`) | 6a.1 |
| A box the page ticks partly by script reads as unchecked | `indeterminate = true`, then `ensure the "Mixed" Checkbox is unchecked` passes | 5b |
| `ensure the "waitTime" setting equals "waitTime"` passes | as written; `equals "zebra"` fails | 6d-1 |
| A slot's kind is typed into the page, and never checked | `enter 'number: {{word}}' into the "Note" Textbox` types `number: banana` | 6a.5 |
| `defs.add` and `defs.copy` lose a type's parts and say ok | `defs.add project --kind type --key "Zed Card" --value '{"query":"css=.b","tags":["checkable"]}'` writes `Zed Card: css=.b`; after `defs.copy PlayBlocks/type/Dropdown --to project`, `select "Red" from the "Colour" Dropdown` is refused | 3m |
| A refused `categories.set` leaves the file broken | `categories.set "W Card" css=.b --words '{"starts":"css=.c"}'` is refused, and then `parse 'click the "Go" Button'` is too | 3m |
