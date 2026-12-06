# Response to Grok's Casita retest (PR #6)

Grok retested `014c0f1` on Casita (`docs/review/grok-casita-retest-2026-12-06.md` on `review/grok-casita-retest-2026-12-06`). Every issue is fixed on `main`; judgment calls 60 to 70 in `judgment-calls-clean-sheet.md`. The next retest is `grok-prompt-casita-retest-2-2026-12-06.md`.

| Issue | Cause | Fix | Proof here (Linux) |
| --- | --- | --- | --- |
| 1. The closed tab's fix not in the record | A `PbError`'s fix stayed on the error object; records and reports read only the message | Every PlayBlocks error that fails a phrase gets `Fix: ...` under its first line | `src/steps/explain.e2e.ts` checks the record and `error-context.md` |
| 2. The desktop viewer draws no boxes | The viewer subtracted the window's screen origin from boxes that are already window-relative | Nothing is subtracted (a test now uses origin -1559, 90) | `src/snapshot/evidence.test.ts` |
| 2. No grafted web nodes in VS Code's failure | The failure's capture ran before the web content loaded | The capture waits up to 5 s for the DevTools port to answer with a loaded page (`settleGraft`) | Windows CI (`graft.e2e.ts`); Grok retests |
| 3. No step budget line | Steps find elements without a capture, and only captures were measured | Finding counts toward the step budget; the first slow find logs one line per page and steps the page down | `src/steps/bigpage.e2e.ts` |
| 4. 22 to 34 s per click on 20,000 rows | Each step resolved its locator seven times; each pass ran the shown filter and the overlay check over the whole page; Playwright's names read Chromium's `element.labels`, 20 s cold | The element is found once and held for the step; filters run on the candidates only; labels found from the labels' side; on very large documents names are compared in PlayBlocks' engine; the frozen page is reused when nothing changed | 65 s → 1.4 s per click without tracing, about 5 s with tracing on (`bigpage.e2e.ts`, 10 clicks) |
| 5. "Text Editor" vs "Text editor" | Locked: double quotes keep case | Unchanged rule; the failure now says the name differs only in case and how to write it | `src/steps/ondriver.test.ts` |
| 6. The first desktop hover failed | Desktop finds failed at once on the first snapshot | Desktop finds look again until the step's timeout; a launched window is read until its tree stops growing | `src/steps/ondriver.test.ts` |
| 7. W27, empty variants | Grok's fixture: no click listener; no declared variants | Nothing to fix | |

Full regression here: `npm run check` and every e2e test pass. Not runnable here: Windows itself, the desktop viewer on a real monitor layout, VS Code, real OS display scaling (needs Dan's sign-out).
