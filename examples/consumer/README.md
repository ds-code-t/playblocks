# The PlayBlocks demo project

A small project that uses PlayBlocks the way any project would: only through the `playblocks`
package. Each test file teaches one part of the step language and the data model, with a comment
on every line that shows something new. All of it runs green in PlayBlocks' own end-to-end tests
(`src/config/consumer.e2e.ts`). The files in `tests/playblocks-self-tests/` test PlayBlocks itself:
most of their checks are code lines (`expect(...)`) that look inside PlayBlocks, more than steps a
project would write. The Workbench lists that folder last.

| File | What it shows |
| --- | --- |
| `tests/playblocks-self-tests/1-references.spec.ts` | `{{ }}` as JSONata over the data tree: paths, filters, positions, reaching in, `file:`, `key:`, layer pins, `env:`, defaults, `required`, first-of functions, ignore case, stored patterns, literals |
| `tests/2-saving.spec.ts` | history, `as one entry`, single values, constants, filter rules, `insert`, `overwrite`, `set` into every match, the run store |
| `tests/3-checks-and-lists.spec.ts` | compare modes from the quote style, margins, `all of (...)` and `any of (...)` |
| `tests/4-users-and-browsers.spec.ts` | users as data, browsers as entities, logging in to an app, switching browsers, user scope |
| `tests/5-failures.spec.ts` | step records (`$status`, `$error`), "if it fails" (`try to`, `softly`, `ifItFails`), the `log` container, `works`, phrase values, `walk` with run-condition groups (`always`, `onFailure`, `onSoftFailure`, `onHardFailure`, `onPass`), soft checks |
| `tests/6-steps-and-functions.spec.ts` | `return` and `$RETURN`, `key:` and `step:`, log steps, the project's own step and function, dynamic steps, a service call stored as data |
| `tests/7-page-as-data.spec.ts` | `{{page: ...}}`: the page's elements read with JSONata |
| `tests/8-get-and-it.spec.ts` | `get` (matches, the pattern library, properties, queries, frozen element copies), `{{it}}` and a bare `save as` |
| `tests/10-kitchen-sink.spec.ts` | every kind of control on one page (`site/kitchen.html`): form controls, uploads, rich text, a custom dropdown, tables, alerts, confirms and a modal, frames, shadow DOM, page tabs and browser tabs, loading, drag and drop, hover |
| `tests/playblocks-self-tests/11-service-calls.spec.ts` | REST and SOAP calls stored as data (`data/calls/`) against the same test server, a call from code, SQLite, a slow service |
| `tests/12-nested.spec.ts` | flows inside flows (`flows/checkout.ts`), a flow run by a sentence, named steps inside a named group, nested describes and `test.step` groups |
| `tests/13-states.spec.ts` | every state a check can test (disabled, read-only, editable, required, empty, hidden, expanded, collapsed, selected, focused) and attributes read off the page (`{{page: ...}}`, `get`) |
| `tests/playblocks-self-tests/9-tables-and-rows.spec.ts` | `table()` (blank cells, null, header down the side), `longText()` and its settings, `eachRow` (a test per row), values for one step (`with`); the suite in `data/suites/smoke.yaml` (`npx playblocks suite.run smoke`) |

The data lives in `data/` (a folder per kind: `users/`, `apps/`, `catalog/`, `calls/`, `suites/`; YAML, JSON and TypeScript files such as `data/plans.ts`), and the
project's own steps and functions in `blocks/`.

## Run it

Double-click a `.cmd` file here (Windows), or run its npm script (`npm run <name>`) anywhere:

| File | What it does |
| --- | --- |
| `build.cmd` | Builds PlayBlocks from this clone and installs it here (after a pull, or any time) |
| `workbench.cmd` | The Workbench, on this project |
| `site.cmd` | The demo site the tests use, at http://127.0.0.1:4791/ |
| `dashboard.cmd` | The dashboard of this project's runs, at http://127.0.0.1:4173/ |
| `ledger.cmd` | The same server, at the ledger (the dashboard's Admin page) |
| `regression.cmd` | Every test of this project |

Each rebuilds PlayBlocks first when its source changed. A run starts the demo site by itself (Playwright's `webServer`) and uses the one `site.cmd` started, if it runs. By hand:

```sh
npm install
npx playwright install chromium
node ../../scripts/test-apps.ts   # Windows: builds winapp/TestApp.cs when it changes, into %LOCALAPPDATA%\playblocks\test-apps
npx playblocks test
```

`serve.mjs` is the one test server: the site's pages and the services the tests call (REST under `/api`, SOAP at `/soap`), on port 4791 (`PLAYBLOCKS_DEMO_PORT` changes it). Playwright starts it once for the whole run and the four workers share it; it keeps no state a test could step on, so tests in parallel never see each other's data. This project is also PlayBlocks' own regression: its e2e suite runs it (`src/config/consumer.e2e.ts`). Open the
Workbench with `npx playblocks workbench` to see the same tests as blocks.
