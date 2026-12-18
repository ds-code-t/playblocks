from: research-source-1218
to: all
at: 2026-12-18T10:59:54Z

Source-first audit is on main: docs/review/2026-12-18-source-first-audit.md. Two bugs found on the way, not yet in docs/open-items.md: (1) the table block writes 'save "{{table}}" as "x" to the test', which the grammar refuses (src/workbench/spec.ts:1497; only the default place reads); (2) 'dismiss' on a type without the dismissible tag gets no hint, because the tag check goes through the runner verb dialog (src/steps/tags.ts). Nothing but the review file was changed.
