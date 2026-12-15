# PlayBlocks

PlayBlocks adds reusable steps, templating, scoped data, service calls, run records, a dashboard, and an agent-ready Workbench to Playwright test suites. Finished tests are ordinary Playwright tests that run with `@playwright/test` and the PlayBlocks library alone.

Status: the phases of `docs/plan.md` up to 64 and most of the 2026-12-04 roadmap are built (see the plan's "Roadmap in progress" for what is still open). Not yet published to npm. Pending: the round 6 Windows retest (`docs/regression/hcr.md`), and publishing the dashboard to GitHub Pages (see `docs/plan.md`).

`examples/consumer/` is a demo project that uses PlayBlocks only through its package, with one self-explaining test for each part of the step language and the data model, a kitchen-sink page with every kind of control, and service calls against its own test server. It is also PlayBlocks' regression. Start there.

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
  await pb('call the "createCustomer" Service');          // data/calls/createCustomer.yaml
  await pb('ensure the "Total" Text has text "{{total}}"');
});
```

 Steps can name who acts and combine queries:

```ts
test('approval', async () => {
  await pb('User Alice logs in to the "Shop" App');                                       // data/users, data/apps
  await pb('User Alice clicks every "Approve" Button');
  await pb('in the "Orders" Table, ensure the number of Rows is at least 2');
  await pb('click the Button where "bg~#d32f2f<12 AND NOT text=Cancel"');               // query language
  await pb('ensure the "Email" Textbox has an error "is required"');                     // markers next to a field
  await pb('click the last "Open" Button in the 2nd group');                             // groups, Sections, items
  await pb('hover over the "File" Menuitem -> hover over the "Export" Menuitem -> click the "PDF" Menuitem'); // one gesture
  await pb('save the "Order ID" Text as "id"', { name: 'createOrder' });
  await pb('enter "{{createOrder.id}}" into the "Search" Textbox');                       // named step
  await pb('enter "{{users.admin.name}}" into the "Name" Textbox');                       // data/users/admin.yaml
  await pb('ensure \'{{page: elements[checked].name}}\' contains \'email\'');               // the page as data, ignore case
  if (await pb.test('the "Cookie" Button is visible')) await pb('click it');
  await pb('try to click the "Dismiss" Button');                                         // true or false, never fails
  await pb('get "caseId" matching "Case (\\d+)" from "{{email.body}}"');                 // saved as caseId
  await pb('save "{{$default(nickname, \"Guest\")}}" as "shown"');                       // $ functions, no pipes
});
```

```sh
npx playblocks test              # runs Playwright with the PlayBlocks defaults (or your config merged in)
npx playblocks records list      # run records: steps, entities, errors, calls, traces
npx playblocks dashboard         # link to the live dashboard (served by the local hub)
npx playblocks workbench         # visual editor, live sessions, collaboration with agents
npx playblocks mcp               # MCP server for AI agents (core tools + `op`; PLAYBLOCKS_MCP_TOOLS=all for every tool)
npx playblocks init              # point this project's AGENTS.md and CLAUDE.md at the installed guide, add the MCP server
npx playblocks agents guide [chapter]   # the guide for AI agents (it ships in node_modules/playblocks/guide/)
npx playblocks triage "<test or error>" # a failure's history, what changed, and what failed with it
npx playblocks services init     # the standard service health test and data/services.yaml
npx playblocks ops               # a short index of groups; ops <group>, ops <op>, ops --all
```

## Parts

| Module | What it does |
| --- | --- |
| `registry`, `cli` | One operation registry with tags; the `playblocks` command; JSON reply envelopes |
| `config` | Zero-setup defaults, `defineConfig`, `playblocks test`, `config show` |
| `watch` | One event stream per page for agents and run records: console, errors with stacks, network, WebSockets, dialogs, downloads, navigation, the person's input, DOM changes, page issues (CORS, mixed content, cookies); cursors, filters, redaction, `diagnose`, `vitals`, `audit` (Lighthouse), `--lines` |
| `sandbox` | Throw-away branches of the project files in `.playblocks/sandboxes/`: write, diff, run, promote, drop, expire |
| `data` | Run, worker, test, and step scopes; `step`, `flow` (sealed reusable flows); the key catalog (any YAML/JSON file is data); lookup layers; save history; named steps |
| `template` | `{{...}}` references on JSONata over the data tree and saved values; prefixes (`key:`, `file:`, `step:`, `page:`, `env:`, `secret:`, layer pins), defaults, masking |
| `select` | The query language: AND, OR, NOT, `>>`, colours, images, XPath 3, named selectors, explain |
| `records`, `record-tools` | Reporter and run records; list, open, rerun at the recorded commit, branch, export |
| `calls` | REST, SOAP, and SQLite calls with one request/response shape |
| `describe`, `snapshot` | Element descriptions; composite snapshot engine with human view levels, queries, identity |
| `driver`, `driver-browser`, `driver-windows` | Driver interface; Playwright and Windows UI Automation drivers |
| `agent`, `mcp` | Agent sessions and operations; MCP surface |
| `dashboard` | Index from records and one static dashboard |
| `workbench` | Blockly editor over `.spec.ts`, in-page overlay, chat, guides, recording, shared control |
| `remote` | Remote machines: the machine server (`playblocks machine.serve`), the client and tunnels, the relay, slots and the desktop lease, benching and load balancing, the installer and whole-run workflow |
| `steps` | `pb()` reusable step sentences (the phrase grammar as data), `pb.test`, actors, live-page queries |

ReportPortal: install `@reportportal/agent-js-playwright` (optional), keep the API key in a secret, and set `reportPortal: { endpoint, project }` in the root profile, `profiles/default/profile.ts`; results stream live with each test's steps.

Remote machines: run `npx playblocks machine.serve --allow 10.20.0.0/16 --org acme` on each machine (or `machine.install` for the installer and a GitHub runner), list them on the Workbench's Machines page (or `machines.add vdi-07 --address 10.20.0.7`), and set `runOn: 'Windows 11 with Edge'` in the root profile, `profiles/default/profile.ts`: browsers and apps run there, the script stays here.

Each module has its own README under `src/<module>/`.

## Development

```sh
npm install
npm run check      # type check, lint, module boundaries, licenses, unit tests
npm run test:e2e   # builds, then end-to-end tests with real browsers
```

License: Apache 2.0.
