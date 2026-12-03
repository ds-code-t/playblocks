# The PlayBlocks demo project

A small project that uses PlayBlocks the way any project would: only through the `playblocks`
package. Each test file teaches one part of the step language and the data model, with a comment
on every line that shows something new. All of it runs green in PlayBlocks' own end-to-end tests
(`src/config/consumer.e2e.ts`).

| File | What it shows |
| --- | --- |
| `tests/1-references.spec.ts` | `{{ }}` as JSONata over the data tree: paths, filters, positions, reaching in, `file:`, `key:`, layer pins, `env:`, defaults, `required`, first-of functions, ignore case, stored patterns, literals |
| `tests/2-saving.spec.ts` | history, `as one entry`, single values, constants, filter rules, `insert`, `overwrite`, `set` into every match, the run store |
| `tests/3-checks-and-lists.spec.ts` | compare modes from the quote style, margins, `all of (...)` and `any of (...)` |
| `tests/4-users-and-browsers.spec.ts` | users as data, browsers as entities, logging in to an app, switching browsers, user scope |
| `tests/5-failures.spec.ts` | step records (`$status`, `$error`), "if it fails" (`try to`, `softly`, `ifItFails`), the `log` container, `works`, phrase values, `walk` with run-condition groups (`always`, `onFailure`, `onSoftFailure`, `onHardFailure`, `onPass`), soft checks |
| `tests/6-steps-and-functions.spec.ts` | `return` and `$RETURN`, `key:` and `step:`, log steps, the project's own step and function, dynamic steps, a service call stored as data |
| `tests/7-page-as-data.spec.ts` | `{{page: ...}}`: the page's elements read with JSONata |
| `tests/8-get-and-it.spec.ts` | `get` (matches, the pattern library, properties, queries, frozen element copies), `{{it}}` and a bare `save as` |
| `tests/9-tables-and-rows.spec.ts` | `table()` (blank cells, null, header down the side), `longText()` and its settings, `eachRow` (a test per row), values for one step (`with`); the suite in `data/suites/smoke.yaml` (`npx playblocks suite.run smoke`) |

The data lives in `data/` (a folder per kind: `users/`, `apps/`, `catalog/`, `calls/`, `suites/`; YAML, JSON and TypeScript files such as `data/plans.ts`), and the
project's own steps and functions in `blocks/`.

## Run it

```sh
npm install
npx playwright install chromium
npx playblocks test
```

`serve.mjs` serves the demo site on port 4791 (`PLAYBLOCKS_DEMO_PORT` changes it). Open the
Workbench with `npx playblocks workbench` to see the same tests as blocks.
