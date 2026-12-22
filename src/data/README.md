# data

Values shared per run, worker, test, or step, looked up through layers, highest first: override (`PLAYBLOCKS_OVERRIDE`, `setOverride`), the step and its parents, the test, the run (worker and run), finished named steps, then the files layer. A child step sees its parent's values; a parent never sees a child's.

- The key catalog (`catalog.ts`): any YAML or JSON file in the project is data, keyed by its file name (`users.yaml` gives `users`), wherever it sits; `.call`, `.flow` and `.selectors` suffixes mark the other kinds; a file may set its own key with `$key`; two files with one key are an error naming both when the key is used. Project files (`package.json`, `tsconfig.json`, ...), `node_modules`, results and dot folders are skipped; `ignoreInCatalog()` adds more.
- Saves keep their history: each save to a top-level name adds an entry (`scope.entries(key)`); a plain read gives the latest.
- `table(rows, { header })` turns rows of cells into records (header along the top or down the side); a blank cell (a hole or `undefined`) leaves the field out, `null` and `''` are values. `longText(text, opts)` is literal by default; references, escapes, line endings, normalization and an encoding (bytes for where the text leaves PlayBlocks) are settings.
- `step(title, fn, { name, id, kind, tags })`: a named step's saved values become reachable by its name once it finishes, for the rest of the test that ran it (they end with that test; a step run outside any test belongs to the worker); `onStepMeta` and `onSave` let records keep them.
- `flow(name, fn, { defaults, kind, tags })`: a sealed, reusable container step. The caller passes one map of named values (`checkout({ name: 'Ada' })`, or `run "Checkout" passing "{{buyer}}"` in a sentence) that overrides or adds to the flow's `defaults`; every step inside sees them. Nothing else from the caller leaks in: the flow's scope hangs from the worker and run scopes, not the caller's test or steps. The caller is reachable on purpose through `parent` (`parent.get('key')`, `{{parent: key}}`). A `page` or `user` in the map is used by the flow's steps; otherwise they use the test's browser in focus and the test's user. The flow's name is its address: `{{Checkout.saved}}` once it finishes.

```ts
import { test, expect, step, flow, runData } from 'playblocks';

// globalSetup: runData.set('env', 'qa');  (read-only in workers)
const login = flow(
  'Log in',
  async ({ user, remember }) => {
    /* steps: {{user}} and {{remember}} are readable here */
  },
  { defaults: { remember: false }, box: true },
);
// await login({ user: 'ava' });

test('x', async ({ data }) => {
  data.set('customer', { name: 'Ava' });
  await step('outer', async () => {
    data.get('customer.name');
  });
});
```

Plain `@playwright/test` code can import `data` and `step` directly; the test scope is found from `test.info()`.

## Definitions, a step's own definitions and named elements

- `valve.ts`: the heap safety valve. After a save, when the heap is fuller than the `heapValve` setting allows (0.85 of its limit by default; `off`), the largest saved values (64 KB and up) of the scopes in use move to disk as large-value files, largest first; `Scope.read` reads them back as they were, and the run log notes what moved (`onHeapRelief`).
- `defineValue(name, fn, { gives })`: a project-wide definition, `gives` the kind of value it makes (`money`), as which it is read; each use of `{{name}}` runs `fn(ctx)` (`ctx.last`, `lastAt`, `lastKeys`, `made`, `keys` with step, loop, pass and test, `keep()`), which decides whether to keep its last value or make a new one. Ready-made: `cache.once`, `oncePerPass`, `oncePerStep`, `oncePerTest`, `forTime`; generators `generate.guid({ digits, letters, dashes, length, upper })`, `timestamp`, `number`, `text`. Definitions answer after everything saved and before the data files; `onDefinitionUse` says cached or fresh.
- `defines(defs, scope)` and `step(title, fn, { defines })`: definitions for one step and its nested steps, worked out only when used, gone when the step ends. A spec's `given` lines (`given "x" is …`) arrive here: the steps module gives them to the next step's `defines`. An async definition (a subflow) is read with the template module's `resolveAsync`.
- `markLoop(scope)` and `setLoopPass(scope, n)`: loops (repeat and `for`) say their pass, which per-pass caching reads.
- `element.ts`: a `NamedElement` is an element kept by a name (`nameElement`) or a save: its type, the words it was found by (its `original`), its value and its parts by name (`text`, and each member of its type), as they were when it was kept. `{{name}}` gives its value, `{{name.label}}` a part, which the steps module's one reader reads off the frame when it is asked for. `thingKept` gives what it is kept as; its `key` is what the steps module finds it again by, and nothing here looks into it. `findNamed` finds one again, itself (`.live`) or by its words (`.query`), falling back with a warning by `useNamedFallback`.
- `written.ts`: a value as it leaves the process (the run store, a large value's file, a run's starting values, a step kept for the run, the suite's map). One that is more than its text is written with its type, `{ "$type": "date", "$original": "12/10/2026", "$plain": … }`, its plain form with it, so another locale never changes what it means; an element with its parts, which another worker then has with no frame (`writeKept`, `readKept`, `toJson`, `fromJson`). Those keys and no other make a value one of these: any other map is plain data, whatever its keys. `cameAs` says what a value was read as and how it came, for the record. A value that holds itself (a page, a response) is refused by name (`refuseRing`).
