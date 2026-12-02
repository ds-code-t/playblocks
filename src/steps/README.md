# steps

Reusable steps: `await pb('click the "Save" Button')`. The sentence is parsed with PlayBlocks' own grammar into a plan and run on Playwright locators inside one `test.step` titled with the sentence.

- Actions: navigate, click, double click, right click, hover, enter, overwrite, clear, select, check, uncheck, press, scroll, attach, wait; checks `ensure` (hard) and `verify` (soft); `save ... as "name"`; chained phrases (`, then`, `and`) and `it`.
- Elements: the shared `describe` grammar mapped to role locators; `in` scoping; `near`, `after`, `before`, `above`, `below`, `left of`, `right of`; ordinals; states.
- Human mode (default) uses real input and reveals collapsed content first; full mode (`use: { playblocksMode: 'full' }`) fills values directly and can reach hidden elements.
- `defineStep(/pattern/, fn)` adds project sentences; `registerCategory()` adds element categories.
- CLI: `playblocks parse "<sentence>"`.
