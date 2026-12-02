# PlayBlocks data model: proposal

Status: proposal for Dan. Nothing in the repo was changed. Sources: PlayBlocks `main` (AGENTS.md, docs/design.md, docs/plan.md, `src/data`, `src/template`, `src/calls`, `src/steps`, `src/workbench/spec.ts`, `src/workbench/site/blocks.js`, `site/app.js`) and pickleball tag `3.0.0` (read for behavior only; nothing copied).

## 1. Pickleball's parsing map, as the user saw it

Sources read: `docs/mapping-and-templating.md`, `docs/service-call-scenarios.md`, `docs/component-scenarios.md`, `docs/nested-steps.md`, `docs/data-values-and-elements.md`, `docs/java-values.md`, and, to confirm order and inheritance, `src/main/java/tools/dscode/common/mappings/` (`MappingProcessor`, `NodeMap`, `StepMapping`).

**Layers.** Every step had a "parsing map": an ordered stack of "node maps". A plain `<name>` was looked up in this order, and the first hit won:

1. override
2. phrase (values local to one phrase of a sentence)
3. step: the step's own map, then its parent's, then the grandparent's
4. passed (the caller's invocation row)
5. example (the Examples row)
6. run (the default target for `save` and `MAP`)
7. singleton
8. global (loaded configs)
9. default

There was also a second "singleton order" that moved singleton up to second place for some reads.

**Inheritance.** A child step saw its parent's step maps; a parent never saw a child's. A called scenario (component or service call) started with a fresh scenario map plus passed and example values. To reach the caller you wrote `PARENT.SCENARIO:x`, `PARENT.PARENT.STEP:x` or `ROOT SCENARIO:x`. Writes went to a chosen layer (`MAP ... TO STEP MAP`, `TO RUN MAP`, ...). The Java API had a get/save pair for each layer.

**Other ways to resolve a value.** Each of these had its own rules:
- Collections: saving a key again appended to it. A bare read gave the latest value; `#2` or `[]` reached earlier ones or the whole list.
- An optional `?name` slot was used when `name` was missing or blank.
- Sources: `config:`, `file:`, `data:` (scenario markers), `data:/` (data files), `entity:`, `value:`, `pkb_*` run variables, custom prefixes, `<$CALL:...>` (runs a call inside a template), and the deprecated `<&feature.scenario.step>` (a step's return value).
- About 20 `~DIRECTIVE;` conversions, `::` query pipelines (JSONata), `~merge;`, `~unresolved;`, `~unquoted;`, `~[~ ~]~` bookends for XML, `~^^ ^^~` masks, special markers for null and infinity, and `<{...}>` expressions.
- Lookups ignoring case, and the Workbench "Map" tab (`engine map set`) that put values on a fork just before a given step.

**Service calls.** A call was a scenario. Its steps mapped `REQUEST` (and `CONFIGURATION`) into the scenario map, `EXECUTE SERVICE CALL` wrote `RESPONSE`, and `RETURN` chose the result. `RUN "key" SERVICE CALL` (or `RunKey`) saved that result, or the whole scenario map, under a key in the run map, so later steps read `<seedCall.RESPONSE.body.id>`. That key was the only way to name and refer to a step.

**Worked:** parent-to-child inheritance; calls and flows as reusable units with one request and response shape; results saved under a key and read by path; errors instead of blanks.

**Heavy:** nine layers plus a second order; layer names inside references; several ways to address data by path; a template syntax that grew its own languages; collections that append silently; side effects inside templates (`$CALL`).

### Keep, simplify, drop

| Pickleball feature | Verdict | Why / PlayBlocks form |
|---|---|---|
| Child sees parent, parent never sees child | Keep | Already the step scope chain |
| Run map (the shared default) | Simplify | Run scope (read-only in workers) plus test scope |
| Step map per step | Keep | Each `step()` has a scope; a named step publishes `in`/`out` |
| Passed and example maps | Simplify | Explicit arguments (`values`) checked first |
| Override, default, singleton maps; second order | Drop | `default(...)` filter, call `defaults`, and config cover them |
| Global/config map | Simplify | `config:` source |
| `PARENT.` / `ROOT SCENARIO:` prefixes | Drop | Name the step, then refer to it by its key |
| `RunKey` result saving | Keep | `as: 'name'` on a call, step or group |
| `RETURN` / whole map as the result | Simplify | The return value, optionally reshaped by `map` |
| Collections that append, `#n` | Drop | A key holds one value; lists are plain lists (`[-1]`) |
| `?name` optional slot | Drop | `default(...)` |
| `file:`, `data:`, `data:/` by path | Drop (deprecate `file:`) | Catalog keys |
| `entity:`, `secret`, masking | Keep | Already built |
| Directives, pipelines, bookends, masks, markers | Drop | A few filters (`json`, `text`, `default`, `mask`); queries are a later optional module |
| `~merge;` | Drop | Merge in code, or in a data file with an explicit `extends` |
| `$CALL` in templates, `<&step>` | Drop | No side effects in templates; named steps instead |
| Values injected on a fork before a step | Keep later | Workbench/DoltLite sandbox only, never in plain runs |

## 2. What PlayBlocks has, and the gaps

Built: run → worker → test → step scopes (`step()`, `component()`); `{{...}}` templates with nested references, sources, filters, and missing-reference errors with candidates; calls with one request/response shape, `defaults`, `saveAs`, bound SQL, and the response saved in the caller's scope; `pb()` with `save ... as`; Workbench blocks for step, group, test, component, component call and data (`const x = json\`...\``), plus a pill *palette* that pastes `{{name}}` text into a field.

Gaps against Dan's goal:
1. No key catalog. Calls are found by folder path (`calls/`), `file:` takes a path, and data blocks are local constants of one spec. Principle 13 is not met yet.
2. Call keys cannot have a namespace: `saveAs` turns dots into `_`.
3. Steps and groups cannot publish named inputs and outputs. Only calls and `save as` write results.
4. No response mapping: the whole response is saved.
5. Values are not resolved again: a data value that contains `{{...}}` stays text, so there are no references inside references across data sets, and so no cycle detection is needed yet.
6. Pills are text, not blocks. Data cannot be opened in its own workspace. A call block takes a free-text argument string.

## 3. Proposed model

### 3.1 One key catalog

The `keys` module is on the library side and has no dependencies beyond `yaml`. At the first lookup in a worker it scans the project (Playwright `rootDir`, skipping `node_modules`, `.git`, `.playblocks`, and results folders) for these file names:

| File | Kind | Key |
|---|---|---|
| `*.data.yaml`, `*.data.json`, `*.data.ts` | data set | file stem plus top-level keys: `users.data.yaml` with `admin:` gives `users`, `users.admin` |
| `*.call.yaml`, `*.call.json`, `*.call.ts` | call | the stem, or a `key:` field (`orders.create`) |
| `*.flow.ts` | component | the `component()` name or its export name |
| `*.selectors.yaml` | selectors | stem plus entry |

- Folders never form part of a key, so files can move freely. A file may set `key:` to override its stem.
- Two files claiming the same key is an `E_CONFLICT` error that names both files.
- TS data files `export default` a value, so they can use types or logic.
- `calls/<name>.call.json` keeps working, because it matches the same pattern.
- The CLI ops are `keys list|show|where|explain|rename`. `where` is the only place a path appears.

### 3.2 Resolution order

A reference `{{head.rest}}` is resolved in this order, and the first hit wins:

1. Explicit arguments (the call or flow parameters, a `with` object).
2. Scopes: step chain → test → worker → run (unchanged). This includes named results (3.3).
3. Catalog: the longest key that matches the start of the path (`users.admin.email` → key `users.admin`, then `.email`).
4. The `default(...)` filter. Otherwise an error.

That is four layers instead of nine, and there are no layer prefixes. Because scopes come before the catalog, a test can shadow catalog data with `data.set('users', ...)`. `keys explain <ref>` shows which layer answered and what it shadowed.

### 3.3 Named steps: steps and data are the same kind of thing

Any step, group, call or component can be given a key with `as`. When it finishes, it publishes one record under that key in the scope where it was called (as calls do today):

```ts
await step('Create order', async () => {
  await pb('click the "New order" Button');
  return call('orders.create', { customer: '{{users.admin}}' });
}, { as: 'createOrder', map: { id: '{{out.body.id}}', total: '{{out.body.total}}' } });

await pb('enter "{{createOrder.id}}" into the "Search" Field');
```

- **Record shape:** `{ in, out, status, ...mapped }`. `in` is the resolved inputs. `out` is the return value or response. `map` adds named fields resolved against `in`/`out`, so `{{createOrder.id}}` and `{{createOrder.out.body}}` both work.
- **Equal to data:** a data set key and a step key are read the same way, so a template or pill cannot tell them apart. Only the catalog keeps the kind, for the editor.
- **Visibility:** later steps in the same parent, and anything nested inside them. `publish: 'test'` lifts the record to the test scope. Playwright tests are independent, so nothing crosses tests except run data.
- **Call definitions** may carry a default `map:` and `as:`. The site where the call is used overrides them.

### 3.4 Nested references, cycles, and missing keys

- Catalog data is stored as written and is resolved when it is read, recursively, in the reader's scope: `orders.new` may contain `{{users.admin.id}}`.
- Values set at run time and published records are values: they are not resolved again.
- A resolution stack catches cycles: `E_TEMPLATE cycle: orders.new → users.admin → orders.new`. Depth is capped at 32.
- A missing key reports the key, the layers searched, the nearest catalog keys and scope keys, and, for a path below a catalog key, the file that holds the parent key.

### 3.5 Plain runs, and what DoltLite adds

Discovery and resolution need only the files plus `yaml`. The catalog is built once per worker and cached in memory. Nothing reads `.playblocks/`, so `npx playwright test` with `PLAYBLOCKS_LIBRARY=0` behaves the same way (principles 3, 12, 13).

DoltLite (optional) mirrors the catalog files already. It adds:
- **Usage:** the keys each run resolved, with file, Git blob and a masked hash of the value.
- **History:** per-key history and "which runs used this version".
- **Sandboxes:** branches for editing data and trying it before it is promoted to files.

## 4. Blockly representation

- **Pill block.** A rounded output block whose label is the key path (`users.admin`). It drops into any value slot. Inside sentences, the phrase-row editor shows `{{...}}` as inline pills. The spec still holds the plain `{{key}}` text.
- **Data tab.** Clicking a pill opens a workspace tab named after the key, with a breadcrumb (`orders.new › items[0]`). The tab holds nested blocks:
  - object: a C-shaped block of `key: value` rows
  - list
  - scalar (text, number, true/false, null)
  - text-with-pills
  - nested reference pills

  A pill inside a pill opens another tab. A cycle shows a warning badge instead of opening. Each tab can switch to a text view (CodeMirror), which stays the default for large data, as design.md decided.
- **Parameterized step block** (call, flow, or `defineStep` with data):

  ```
  call [orders.create]  with [orders.newPayload]  as [createOrder]
    map  id    ← [out.body.id]
         total ← [out.body.total]
  ```

  The input slot takes a pill (the default) or an inline data block (a one-off value that saves as a literal object in the spec). The `map` slot holds rows of a field name and a pill.
- **Named collapsible group.** The existing group block gains an `as` field. When collapsed, it shows its name and an output pill that can be dragged into later steps.
- **Round trip.** Specs keep the Babel splice: an unchanged block is written from its original text. Data files are edited in place:
  - YAML through the `yaml` Document API, which keeps comments and changes only the edited nodes.
  - JSON by replacing the exact text range of the changed value.
  - TS data only when the export is a literal object (Babel ranges). Anything else opens read-only as a code block.

  Unchanged files stay byte-for-byte the same. `keys rename` updates every reference after a dry run.

## 5. Phased rollout

Each phase runs only its targeted tests, following plan.md.

1. **Key catalog.** `keys` module, discovery, conflicts, `keys list|where|show`, catalog lookup as layer 3, and calls found by key. Tests:
   - discovery in a `freshProject` with moved folders
   - duplicate-key error
   - an e2e plain `npx playwright test` with no `.playblocks/` that resolves `{{users.admin.email}}` and `call('orders.create')`
   - a test that loads TS data in a worker
2. **Resolution.** Lazy catalog templates, cycles, the depth cap, missing-key reports, `keys explain`, and deprecating `file:`. Tests: cycle message, shadowing, and error candidates.
3. **Named steps and mapping.** `as`, `map` and `publish` on `step`, `component`, `call` and `pb`; the record shape; the spec scanner reads and writes `as`/`map`. Tests: visibility rules, a mapped response, and round trips.
4. **Pills and data tabs.** Pill blocks, the data workspace, the call block with input and map slots, and the named group output pill. Tests: `editor.e2e.ts` cases, and an unchanged spec saved byte-for-byte.
5. **Editing data files.** YAML/JSON/TS writers and `keys rename`. Tests: byte-for-byte for untouched files, comments kept, and rename across specs and data.
6. **DoltLite usage and history.** Key usage in records, key history, and "where used" in the dashboard. Tests: a run with the library off has complete plain records; a run with it on lists the resolved keys.

**Risks**
- Dynamic `import()` of `.ts` data inside Playwright workers depends on Playwright's loader. Verify this first; the fallback is YAML/JSON only for data.
- Scan cost on large repositories: cache by mtime and allow a configurable include glob.
- Shadowing surprises: mitigated by `explain` and a warning when a scope key hides a catalog key.
- Secrets in data files: allow `{{secret:...}}` only, and warn on values that look like secrets.
- YAML formatting drift on edit.

**Open questions for Dan**
1. Are the suffixes `.data`, `.call`, `.flow` and `.selectors` acceptable, and may a file declare its own `key:`?
2. Should catalog data resolve in the reader's scope (proposed) or in its own context?
3. Should named results default to the caller scope (proposed) or the test scope?
4. Is dropping pickleball's appending collections and the `?name` slot fine?
5. In the call block, should the input be a pill by default, with an inline data block allowed?
6. Should a step's `in` record include every resolved argument (useful) or only declared inputs (smaller records)?

## Decisions (Dan, 2026-12-02)

1. Revised the same day: any YAML or JSON file in the project is data, keyed by its file name, with no `.data` suffix needed (`users.yaml` with `admin:` gives `users.admin`). Project files such as `package.json` and `tsconfig.json`, `node_modules`, the results folder, and `.playblocks` are skipped, and the config can add to that ignore list. Suffixes stay only for things that are not plain data: `.call`, `.flow`, `.selectors`. A file may declare its own `key:`. Two files claiming the same key is an error naming both. Folders never form part of a key.
2. One store of keys, looked up through layers, highest first: override (command line, environment, or config, for a whole run), step (and its parent steps), test, run, files (YAML/JSON data and catalog entries), then a default written in the template. This matches pickleball, where step maps also came before the run map. It replaces the question of whose scope a data set resolves in: every reference walks the same layers.
3. A reference can be pinned to one layer with a prefix: `{{file:users.admin.name}}`, `{{run:...}}`, `{{test:...}}`, `{{step:...}}`, `{{override:...}}`. Prefixes name keys, never file names or paths. In the Workbench, a data pill shows the key and has a small menu to pin its layer, which writes the same prefix.
4. A reference can list several layers in its own order: `{{run,file:users.admin.name}}` looks in run, then files, and nowhere else. In the Workbench the pill's popup lists every layer; the person ticks, unticks, and drags them into order, and the pill writes that prefix. Pills are color-coded: plain (normal lookup order), and a distinct color when pinned to a custom set of layers, with the layers shown on hover. The explain output for a reference names the layer that answered.
5. Saving is explicit and says where: built-in phrases save a value to the current step, its parent step, the test, the run, or the override layer (for example `save the "Order ID" Text as "id" to the test`). There is no hidden default to learn; the plain form saves to the current step.
6. A value saved to a step is read by its plain name (`{{id}}`) inside that step, after the save, and in every step nested under it, through the parent-to-child inheritance, unless a higher layer answers first.
7. Every step can have an address. Outline numbers (`1`, `1.1`, `1.2.1`) are shown in the Workbench, logs, and run records for orientation only; references never use them. When a step is first referenced, it gets a permanent ID: a short random ID (for example `s7f3k2`, checked unique in the project) written into the spec as an option on that step, so it survives edits, moves, and renames. A content hash is not used, because editing the step would change it. A step may have a readable name instead or as well (`createOrder`). Once a step has finished, its saved values are reachable from anywhere: `{{#s7f3k2.id}}` or `{{createOrder.id}}`; the Workbench shows such references as pills with the step's current number and name. Finished steps form their own layer, kept with the run. A step name that clashes with a data key is an error naming both.
8. Revised again the same day, after Dan weighed it: specs must keep looking like normal Playwright tests, so steps do not all get written IDs. Every step has an automatic key (file, line, and sentence hash, as run records already have) used for logs, run history, and jumping to a step. A step gets a permanent ID written into the spec only when something references or bookmarks it. That ID can be added by the Workbench or by a CLI command (so nothing depends on the Workbench); it never changes once assigned, and a readable name can be given as an alias.
9. Saved values keep their history (kept from pickleball, question 4 settled). Each save to a plain top-level name adds an entry instead of overwriting, so a call or step that runs several times, or a loop, loses nothing. A bare read (`{{orderId}}`) gives the latest entry; `{{orderId[]}}` gives every entry in save order, and `{{orderId[0]}}` or `{{orderId[-2]}}` reach single entries. A dotted or nested path (`{{order.status}}`) and an object merge replace, as in pickleball. A saved list is kept as one entry (pickleball split it into separate entries), so a bare read of a saved list returns the whole list, and `{{rows[-1][1]}}` reaches an item inside it. History is kept per layer, so a step's entries go with that step.
10. How a reference picks from a key's history is a modifier on the reference, which replaces pickleball's `?name` slot. The default is the latest entry. Other picks: all entries as a list (a single entry becomes a list of one), a position, the latest or first non-empty entry, the first numeric entry, and similar filters. In the Workbench each is a choice on the data pill; in the spec it is plain text the pill writes, so specs work without the Workbench. Text form (confirmed): a pipe after the key, such as `{{orderId | all}}`, `{{orderId | lastNonEmpty}}`, `{{orderId | firstNumber}}`, and `{{orderId | default("none")}}` for a fallback.
   To keep the syntax unambiguous: a `|` outside quotes always starts a modifier; a key that really contains `|` writes it escaped as `\|` (and `\\` for a backslash). Values never need escaping, since a value is never written inside the reference, and a `|` inside a quoted argument is plain text. In the Workbench the pill shows the key as plain characters, with no escapes, and shows each modifier as its own graphical segment, so neither pipes nor escapes appear there; modifier arguments are quoted or numeric; modifiers chain left to right (`{{orderId | all | lastNonEmpty}}`); the layer prefix comes first (`{{run:orderId | all}}`); an unknown modifier is an error naming the known ones, raised when the spec is saved or checked, not only at run time.
11. One block for data: the pill (question 5 settled). There is no separate inline data block. A pill either references a key (`orders.new`) or holds its own data, defined right there. Clicking either kind opens the same data tab editor. In the spec, a referencing pill is written as `{{orders.new}}` and a pill with its own data as a plain object literal, so the spec still reads as normal code. A referencing pill opens locked (read-only). The tab shows the file and where else the key is used, and offers two explicit choices: "unlock" to edit the file itself (every user of the key sees the change), or "make a local copy", which turns it into a pill with its own data for this step only. A pill with its own data opens unlocked, and can be turned into a file key with one action when it grows or is reused.
12. A step's run record keeps every resolved value (question 6 settled), each with the layer that answered it (override, step, test, run, file, or template default) and the modifiers applied. Secret fields stay masked. Very large values are cut short in the record with a note of their full size; when the library is on, it keeps the full value. The plain records stay complete on their own, as AGENTS.md principle 12 requires.
13. Question 3 (the default scope of named results) needs no answer: saves always name their target (decision 5).

14. Escaping, one rule everywhere (Dan, 2026-12-02). Outside `{{ }}`, step text is plain: `|`, quotes and backslashes mean nothing special, and only a literal `{{` needs escaping, written `\{{`. Inside `{{ }}`, a backslash makes the next character plain: `\|`, `\}`, `\.` (a dot inside a key name), `\,` and `\:` in keys, and `\"` or `\'` inside a quoted argument, with `\\` for a backslash itself. Arguments may use single or double quotes, so `'say "hi"'` needs no escaping. The Workbench never shows escapes: pills, data tabs and phrase rows show the plain characters, and the writer adds escapes only where the text form needs them. A dangling backslash or an unclosed quote is an error when the spec is saved or checked.
15. Values are typed and nest (Dan, 2026-12-02). Inside `{{ }}` is a small expression: text in quotes (`"42"` is text), bare numbers (`42`, `4.2`), `true`/`false`, `null` (empty), lists `[a, b]`, objects `{name: "x"}`, key references (`user.name`), and functions that take other values (`firstNonEmpty(user.name, "Guest")`, `all(orderId)`, `first(...)`). Any of these can sit inside another. A pipe is shorthand for passing the left side as the first argument: `orderId | default("none")` means `default(orderId, "none")`, so decision 10's modifiers and functions are one mechanism. Each value can be asked to come back in a given form (list, latest only, text, number); when the value cannot be converted (for example `"abc"` as a number), that is an error naming the value and the reference.
    In the Workbench every value is a pill with a color by type: text, number, true/false, empty, list, object, key reference, function. Pills are compact by default and read like the text: a text pill shows just its quoted text, a number shows the number, a reference shows the key, a function shows its name with its argument pills inside. Clicking a pill expands it to show its type in a dropdown (text, number, true/false, and so on), its return form, its layers for a reference, and its contents; for a reference or a call, the same click opens the file or call it comes from, as in decision 11. The text form in the spec is always what the pills write, so specs read the same without the Workbench.
16. The spec and its run log are one view (Dan, 2026-12-02). A run's log is shown with the same blocks and pills as the spec, linked step for step. Each pill can be toggled between its template (`{{orderId | default("none")}}`) and its resolved value for that run, one pill at a time or the whole view at once; nested pills resolve level by level, so you can see which inner value came out empty. This works live during a run (steps fill in as they finish; the running step is highlighted) and afterwards from the records. Every save is recorded with the step that made it, so clicking a resolved value jumps to the step where it was set, and a value that changed shows its earlier entries (decision 9). A failed step is highlighted along with the references it read, so you can follow a bad value back to where it came from. A resolved value can be compared with the same pill in an earlier run. All of this comes from the plain run records (decision 12), so it works with the library off.
17. One number type (Dan, 2026-12-02). `42` and `4.2` are both numbers; whole or decimal, and how many places, are display choices in the pill's dropdown, not separate types. Text that looks numeric (`"42"`) stays text until asked for as a number.

**Status: locked (Dan, 2026-12-02).** Decisions 1 to 17 are agreed. Dan approved it for the roadmap the same day: Phase 23 in plan.md.

18. Steps chosen at run time (Dan, 2026-12-02). A built-in parameterized step runs another step, test, or flow by reference, including one from another file or source; its parameter is the target, and the target can itself be a value (`run {{nextStep}}`), so data or a fork decides what runs. The target is any step address (permanent ID or name, decision 7), a test title, or a flow key; it resolves like any other value and is checked before it runs (an unknown target is an error naming the candidates). It is "run and come back" only: the target's steps run as if inserted at that point, then the test carries on with the next step. There is no one-way jump; skipping ahead is written as a condition on the steps to skip. In the Workbench the block is collapsed by default and drops down into the target's own nested Blockly workspace underneath it; when the target is a value, the spec view shows the reference pill, and the log view (decision 16) fills the drop-down with the steps that actually ran. Forks are a choice block whose branches are targets or nested steps.
19. A flow map view (Dan, 2026-12-02), toggled on beside the blocks. It draws the same specs as a zoomable, draggable graph: tests, flows, steps run by reference, and fork branches, so you can zoom out and see how everything connects and where a branch leads. Blocks stay the way you edit; the map is a view of the same specs and run records, and in a run it highlights the path actually taken. The interactive map uses an MIT-licensed graph library (Cytoscape.js, vendored like Lit), and the same graph can be exported as Mermaid text for docs.
20. Step metadata: kind, tags, and name (Dan, 2026-12-02; revised the same day from a single tag). Pickleball treated a call as a whole component scenario: prepare the data from the inputs, make the request, check and map the response, and return a result. In PlayBlocks that is an ordinary component, functionally identical to any other; what sets it apart is metadata for organization, three separate fields on a component or step:
    - `kind`: exactly one per step, from a small set (plain by default, `service`, and later others). `service` gets its own color and icon in Blockly, its own palette group, and a run record showing each request and response beside the result. `.call` files stay as the bare request definition that service components wrap.
    - `tags`: any number of free labels (`['orders', 'smoke']`), metadata for filtering and organizing. They do not select what runs, unlike Cucumber or Playwright test tags.
    - `name`: the step's readable address (decisions 7 and 8). One name serves every purpose: reading the step's saved values from anywhere (`{{createOrder.id}}`, the step map), a bookmark or anchor to jump to in the Workbench and logs, and the target of the run step (decision 18, run and come back).
    Example: `component('createOrder', { kind: 'service', tags: ['orders'] }, async (input) => { ... })`, where the component's name is its address. Kind and tags belong only to the step that declares them; nested steps are not marked. Filtering by kind `service` or by a tag in the dashboard, the Workbench or the records lists the matching steps themselves (the parents), and opening one shows what ran inside it. A search can still ask for steps inside a matching step as an explicit option (for example, failures inside any `service` step), but that is never the default.
