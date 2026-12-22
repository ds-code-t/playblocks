# Coverage exceptions

Features the coverage map (`coverage.md`) may list with no test, each with the reason.
`src/cli/coverage.test.ts` fails for any untested feature not listed here. Rows:
`` | `name` | template, word, op or setting | reason | ``.

| feature | kind | reason |
|---|---|---|
| `machines.run` | op | A whole run needs a real machine server cloning a real repository with a token: attended (the machine side is covered by `src/remote/wholerun.test.ts`, the run map by its own tests). |
| `action.flag` | template | No shipped word takes it: it is the shape of a project's own verb with a fixed phrase after what it acts on, which `src/backbone/rules.test.ts` adds and reads. |
| `where` | word | Reserved: it means nothing until a profile gives it a meaning, so no line with it runs; `src/steps/reserved.test.ts` proves both. |
