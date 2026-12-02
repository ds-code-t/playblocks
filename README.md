# PlayBlocks

PlayBlocks adds reusable steps, templating, scoped data, service calls, run records, a dashboard, and an agent-ready Workbench to Playwright test suites. Finished tests are ordinary Playwright tests that run with `@playwright/test` and the PlayBlocks library alone.

Status: Phases 0 to 11, 13 to 15, 17, 19, 20, and most of 16 and 18 of `docs/plan.md` are built. Not yet published to npm. Pending: real-Windows verification of the Windows driver, and publishing the dashboard to GitHub Pages (see `docs/plan.md`).

## A test

```ts
// shop.spec.ts — no configuration file needed
import { test, pb, call, entity, data } from 'playblocks';

test('checkout', async ({ page }) => {
  await pb('navigate to "{{env:SHOP_URL}}"');
  await pb('enter "Ava" into the "Name" Textbox, then press "Enter"');
  await pb('click the 2nd "View" Button in the "Orders" Table');
  const total = await pb('save the "Total" Text as "total"');
  entity('order', 'A-1001');
  await call('createCustomer', { name: 'Ava' });         // calls/createCustomer.call.json
  await pb('ensure the "Total" Text has text "{{total}}"');
});
```

```sh
npx playblocks test              # runs Playwright with the PlayBlocks defaults (or your config merged in)
npx playblocks records list      # run records: steps, entities, errors, calls, traces
npx playblocks dashboard         # link to the live dashboard (served by the local hub)
npx playblocks workbench         # visual editor, live sessions, collaboration with agents
npx playblocks mcp               # MCP server for AI agents
npx playblocks ops               # every operation with its tags
```

## Parts

| Module | What it does |
| --- | --- |
| `registry`, `cli` | One operation registry with tags; the `playblocks` command; JSON reply envelopes |
| `config` | Zero-setup defaults, `defineConfig`, `playblocks test`, `config show` |
| `data` | Run, worker, test, and step scopes; `step`, `component`; `test` with the `data` fixture |
| `template` | `{{...}}` references, sources (`env:`, `config:`, `file:`, `secret:`, `entity:`), filters, masking |
| `records`, `record-tools` | Reporter and run records; list, open, rerun at the recorded commit, branch, export |
| `calls` | REST, SOAP, and SQLite calls with one request/response shape |
| `describe`, `snapshot` | Element descriptions; composite snapshot engine with human view levels, queries, identity |
| `driver`, `driver-browser`, `driver-windows` | Driver interface; Playwright and Windows UI Automation drivers |
| `agent`, `mcp` | Agent sessions and operations; MCP surface |
| `dashboard` | Index from records and one static dashboard |
| `workbench` | Blockly editor over `.spec.ts`, in-page overlay, chat, guides, recording, shared control |
| `steps` | `pb()` reusable step sentences |

Each module has its own README under `src/<module>/`.

## Development

```sh
npm install
npm run check      # type check, lint, module boundaries, licenses, unit tests
npm run test:e2e   # builds, then end-to-end tests with real browsers
```

License: Apache 2.0.
