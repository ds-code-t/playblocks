# PlayBlocks

PlayBlocks adds reusable steps, templating, scoped data, service calls, run records, a dashboard, and an agent-ready Workbench to Playwright test suites. Finished tests are ordinary Playwright tests that run with `@playwright/test` and the PlayBlocks library alone.

Status: Phases 0 to 15, 17 to 20, 22, 23 and 25, and most of 16, of `docs/plan.md` are built. Not yet published to npm. The Windows driver passed its first attended run on 2026-12-02 (`docs/regression/hcr.md`). Pending: a retest of the Windows fixes from that run, and publishing the dashboard to GitHub Pages (see `docs/plan.md`).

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

 Steps can name who acts and combine queries:

```ts
test('approval', async () => {
  await pb('User Alice navigates to "/orders", then User Alice clicks every "Approve" Button');    // actors.yaml
  await pb('in the "Orders" Table, ensure the number of Rows is at least 2');
  await pb('click the Button where "bg~#d32f2f<12 AND NOT text=Cancel"');               // query language
  await pb('save the "Order ID" Text as "id"', { name: 'createOrder' });
  await pb('enter "{{createOrder.id}}" into the "Search" Textbox');                       // named step
  await pb('enter "{{users.admin.name}}" into the "Name" Textbox');                       // users.yaml, anywhere
  if (await pb.test('the "Cookie" Button is visible')) await pb('click it');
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
| `data` | Run, worker, test, and step scopes; `step`, `component`; the key catalog (any YAML/JSON file is data); lookup layers; save history; named steps |
| `template` | `{{...}}` expressions: keys, layer pins, sources (`env:`, `config:`, `file:`, `secret:`), typed values, functions and pipes, masking |
| `select` | The query language: AND, OR, NOT, `>>`, colours, images, XPath 3, named selectors, explain |
| `records`, `record-tools` | Reporter and run records; list, open, rerun at the recorded commit, branch, export |
| `calls` | REST, SOAP, and SQLite calls with one request/response shape |
| `describe`, `snapshot` | Element descriptions; composite snapshot engine with human view levels, queries, identity |
| `driver`, `driver-browser`, `driver-windows` | Driver interface; Playwright and Windows UI Automation drivers |
| `agent`, `mcp` | Agent sessions and operations; MCP surface |
| `dashboard` | Index from records and one static dashboard |
| `workbench` | Blockly editor over `.spec.ts`, in-page overlay, chat, guides, recording, shared control |
| `steps` | `pb()` reusable step sentences (the phrase grammar as data), `pb.test`, actors, live-page queries |

Each module has its own README under `src/<module>/`.

## Development

```sh
npm install
npm run check      # type check, lint, module boundaries, licenses, unit tests
npm run test:e2e   # builds, then end-to-end tests with real browsers
```

License: Apache 2.0.
