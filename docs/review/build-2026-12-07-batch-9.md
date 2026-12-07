# Build 2026-12-07: batch 9, network entries and unfilled templates (G127, G128)

**Locked and not built:** nothing.

**One earlier build undone (read this):** batch 5's words-first build (commit e56928f) searched same-origin frames for every element type when nothing answered on the page. That broke the lock of 2026-12-03 (only Loading, dialogs, modals and pop-ups look anywhere; every other type looks here only), which the demo project's test 18 checks. This build removes that frame search; a step names the frame it means (`in the "Payment" Frame, ...`). If Dan wants words first to reach into frames, it is one block to restore (`find` in `src/steps/run.ts`), and the 2026-12-03 lock would change with it.

## What was built

- **G127 (CS 39):** the guide recommends keeping every proxy and certificate entry on the master block and picking them lower down (`guide/running.md`, "Proxies and certificates").
- **G128 (D5 8, 9, 12):**
  - Only a real template counts: `{{` and `}}` with no whitespace just inside either brace and no line break inside; anything else is plain text; spaces in the middle stay allowed. In the template scanner (`src/template/parse.ts`) and the Workbench's pill reader (`src/workbench/site/pills.js`).
  - An unfilled template that is used fails at that step by default: the inherited setting `unresolved` (error by default, allow) was built on 2026-12-05 for typing, choosing, navigating and service calls; its help now says so and names the strict rule.
  - Health checks follow the same rule: the services health probe no longer sends a call's templates as written (`src/calls/services.ts`). The demo's `getPrice` call got a default (`{{$default(item, "pen")}}`) so its probe has a value.
  - Saving keeps a template and fills it when read (as built).
  - Keys are trimmed when saved (`saveValue`, `Scope.set`).
  - Existing templates with spaces just inside their braces are fixed: the demo project, the guide, the steps' README, error texts and tests. Map literals, which needed the spaces (`{{ {"name": "Ada"} }}`), are now raw JSONata: `{{({"name": "Ada"})}}`; lists need no spaces (`{{[{"id": 7}]}}`).

Tests: `template.test.ts`, `pills.test.ts`, `save.test.ts`, the demo project (`consumer.e2e.ts`, 242 tests), `pills.e2e.ts`, `datamodel.e2e.ts`, `services.e2e.ts`, `calls.e2e.ts`, `wordsfirst.e2e.ts`.

## Judgment calls (what, why, how to undo)

1. **An unclosed `{{` stays an error when the rest of the text has no line break** ("the "{{" has no "}}" after it"); with a line break after it, the braces are plain text. A one-line `{{price` is almost always a typo; two braces in a document are not. Undo: the `end < 0` branch in `scan`.
2. **Map literals become `{{({...})}}`**, the documented raw-JSONata form, rather than a new exception to the rule for `{{ {`. The rule stays one sentence.
3. **The demo's priced call got a default** instead of the health check getting an exception, as the lock says health checks follow the same rule.
4. **Frames (see above):** the older, explicit `where` lock wins over the words-first build's frame search; listed for Dan.

5. **A heading at a container's top names it only when the container holds no other heading of the same rank or higher** (words-first linked names, batch 5): otherwise it is the parent Section of two labels, as the label rule says. Found by the full e2e run (`groups.e2e.ts`: `<main>` wrapping Orders and Returns was taken for the "Orders" Section). Research cases still 30 of 30.

Tests: `npm run check` passes. Full e2e suite (`npm run test:e2e`, 172 tests): 165 passed, 6 skipped (attended or platform-only), 1 failed (`groups.e2e.ts`, the heading route above), fixed and rerun with `wordsfirst.e2e.ts` (7 of 7); leak check clean.
