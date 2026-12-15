# Coverage exceptions

Features the coverage map (`coverage.md`, Phase 62) may list with no test, each with the reason.
`src/cli/coverage.test.ts` fails for any untested feature not listed here. Rows:
`` | `name` | phrase, op or setting | reason | ``.

| feature | kind | reason |
|---|---|---|
| `machines.run` | op | A whole run needs a real machine server cloning a real repository with a token: attended (the machine side is covered by `src/remote/wholerun.test.ts`, the run map by its own tests). |
