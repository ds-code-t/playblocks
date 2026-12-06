# Coverage exceptions

Features the coverage map (`coverage.md`, Phase 62) may list with no test, each with the reason.
`src/cli/coverage.test.ts` fails for any untested feature not listed here. Rows:
`` | `name` | phrase, op or setting | reason | ``.

| feature | kind | reason |
|---|---|---|
| `machines.run` | op | Whole-run mode starts a GitHub workflow on a self-hosted runner: attended with a real runner and token (the map it serves is covered by the run map's own tests). |
