# The PlayBlocks demo project

A small project that uses PlayBlocks the way any project would: only through the `playblocks`
package. Each demo test in `tests/` reads as a project writes its tests: step sentences, no code
lines. The files in `tests/playblocks-self-tests/` (`S1`, `S2`, …) test PlayBlocks itself: their
checks look inside PlayBlocks with code lines (`expect(...)`), more than steps a project would
write. The Workbench lists that folder last. Its folder `every-word/` uses each word and template no
other test does, and marks a line that does something else than it says as expected to fail
(`test.fail`), with the reason. All of it runs green in PlayBlocks' own end-to-end tests
(`src/config/consumer.e2e.ts`, and `src/config/consumer-words.e2e.ts` for `every-word/`).
`tests/flows.spec.ts` is the file PlayBlocks writes so that flows marked `{ test: true }` also run as
tests.

| File | What it shows |
| --- | --- |
| `tests/1-saving.spec.ts` | where a save goes: the test, whatever it is nested in; under the name of a group that has one; the run, one map for every test and worker in it, read in a later test |
| `tests/2-checks-and-lists.spec.ts` | lists in a check: all of (...) and any of (...) apply the check to every item, or to any |
| `tests/3-steps-and-functions.spec.ts` | steps give back values: return, key: and step: |
| `tests/4-get-and-it.spec.ts` | get and it: a value read for the phrases after it, the thing the phrase before was on, a name for the rest of the line |
| `tests/5-kitchen-sink.spec.ts` | every kind of control the step language works with, on one page (`site/kitchen.html`) |
| `tests/6-states.spec.ts` | states and attributes: every state a check can test, and attributes read off the page |
| `tests/7-conditions.spec.ts` | ifs written inside a sentence: if, else if and else; the phrases before the if always run |
| `tests/8-repeat-and-waits.spec.ts` | a wait that ends on time, and the chained joiner |
| `tests/9-settings.spec.ts` | settings for a block of steps: the normal joiner drops focus after a text field, the chained joiner keeps it |
| `tests/10-categories.spec.ts` | where an element type looks: a modal is found from inside a frame; with no Main Area, a button in a frame is found from outside it |
| `tests/11-dates-and-endings.spec.ts` | ending a test on purpose: the later steps are skipped and the test passes |
| `tests/12-target.spec.ts` | a test another test runs by path (`S26-flows-by-name-and-path`): run on its own, it uses its default |
| `tests/13-end-and-errors.spec.ts` | a group of steps folded into a pill gives what its return phrase returns |
| `tests/14-hooks.spec.ts` | whenever lines: a block's own rows, watched while its steps run; $HOOK tells a row where it is |
| `tests/15-more-forms.spec.ts` | pasting a long text, closing a browser the test opened, and "verify ... contains" |
| `tests/16-tense.spec.ts` | tense on checks: is and was. A flash is `was visible`; what is on the page now is `is visible`. Each is negatable, over the last phrase or a window of its own (`in the last 10 seconds`) |
| `tests/17-quantities.spec.ts` | how many: element types answer to their aliases and declared plurals; with no position, the first match in reading order |
| `tests/18-colons.spec.ts` | colons: a colon passes what the phrase before it found as the context of what follows, the rest of the sentence or the steps nested under it; after an inline if it stretches the condition over the nested steps |
| `tests/19-unfilled-templates.spec.ts` | unfilled templates: a block can allow a missing reference to be sent as written |
| `tests/20-slots.spec.ts` | slots: the kind of what may fill a reference in front of it, for a thing, a value or a word; what a function says it takes and gives |
| `tests/21-building-values.spec.ts` | values built from others (`plus`, `minus`), found in a text (`the first zip-code in …`) and made anew (`replace`) |

The data lives in `data/` (a folder per kind: `users/`, `apps/`, `catalog/`, `calls/`, `suites/`; YAML, JSON and TypeScript files such as `data/plans.ts`), and what
the project defines itself (users, element types, value types, functions for templates, verbs) in `profiles/default/`, a file each.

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
