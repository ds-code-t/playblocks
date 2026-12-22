# data

Values shared per run, worker, test, or step, and the one look-up that reads them.

- **One kind of map** (`map.ts`). The test, a flow or group with a name of its own, a group, one line and the run each keep what is saved in a `ValueMap`: a name, and its entries, one for each save, oldest first. An entry holds the value and what is known of it: when it was saved, from which step, by which test, how it is masked, and who wrote it where the name is kept per writer. A `Scope` is a place in the chain (its kind, its parent, where its settings come from) with one such map (`scope.map`).
- **Maps with a key** (`keyed.ts`). A step's name is the key of its own map, an entry of the root it runs in: the test, or the flow or group with a name around it. `{{checkout.total}}` is the name `total` in it, `{{checkout.total[0]}}` the first of its saves, `{{first.pay.id}}` one in a group inside it, and `{{checkout}}` what the run gave back. What is told of the run stands there too (`tell`: `$status`, `$runs`, `$RETURN`, `$error` and its times). The same name twice is the same map. A flow's own name is a key nobody wrote: each run of the flow has a map of its own, and a saved value or a data file of that name goes first. One name is one thing: a name used for a step and for a value is refused, naming both. A question about a run (`runOf`, `runNames`) finds it by its name wherever in the test it ran.
- **The one look-up** (`lookup.ts`, `lookUp`), which `data.get`, a reference and the value panel ask: override (`PLAYBLOCKS_OVERRIDE`, `setOverride`); the maps around the step, the nearest first, out to the test's, with each step's own definitions; the worker's, what the run starts with and the run's map; the project's definitions; the data files. The first that has the name answers, and an index picks among that map's saves alone.
- **Where a save goes** (`place.ts`). A plain save (`data.set`, `save … as "x"`) goes to the nearest root around it, past every group, loop and `if` with no name. `data.step.set`, `data.test.set` and `data.run.set` name the place. A path goes where its first name is: into the map of a step's name (`checkout.total`), or into that part of a saved object. `set`, `insert` and `forget` work on the value a read finds, where it is; one nothing has is made as a plain save makes it. The record of a save says its address (`checkout.total`).

- The key catalog (`catalog.ts`): any YAML or JSON file in the project is data, keyed by its file name (`users.yaml` gives `users`), wherever it sits; `.call`, `.flow` and `.selectors` suffixes mark the other kinds; a file may set its own key with `$key`; two files with one key are an error naming both when the key is used. Project files (`package.json`, `tsconfig.json`, ...), `node_modules`, results and dot folders are skipped; `ignoreInCatalog()` adds more.
- `table(rows, { header })` turns rows of cells into records (header along the top or down the side); a blank cell (a hole or `undefined`) leaves the field out, `null` and `''` are values. `longText(text, opts)` is literal by default; references, escapes, line endings, normalization and an encoding (bytes for where the text leaves PlayBlocks) are settings.
- `step(title, fn, { name, id, kind, tags })`: with a name, what is saved in it is kept in a map of its own under that name, and ends with the test (a step run outside any test belongs to the worker); an `id` reads what it saved without changing where it goes (`{{#s7f3k2.id}}`). `onStepMeta`, `onStepRecord` and `onSave` let records keep them; `onStepRun(fn)` is told of each step as it begins, and what `fn` gives is called as it ends.
- `flow(name, fn, { defaults, kind, tags })`: a sealed, reusable container step. The caller passes one map of named values (`checkout({ name: 'Ada' })`, or `run "Checkout" passing "{{buyer}}"` in a sentence) that overrides or adds to the flow's `defaults`; every step inside sees them. Nothing else from the caller leaks in: the flow's scope hangs from the worker and run scopes, not the caller's test or steps. The caller is reachable on purpose through `parent` (`parent.get('key')`, `{{parent: key}}`). A `page` or `user` in the map is used by the flow's steps; otherwise they use the test's browser in focus and the test's user. The flow's name is its address: `{{Checkout.saved}}`.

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

- `valve.ts`: the heap safety valve. After a save, when the heap is fuller than the `heapValve` setting allows (0.85 of its limit by default; `off`), the largest saved values (64 KB and up) of the scopes in use move to disk as large-value files, largest first; a read gives them back as they were, and the run log notes what moved (`onHeapRelief`).
- `defineValue(name, fn, { gives })`: a project-wide definition, `gives` the kind of value it makes (`money`), as which it is read; each use of `{{name}}` runs `fn(ctx)` (`ctx.last`, `lastAt`, `lastKeys`, `made`, `keys` with step, loop, pass and test, `keep()`), which decides whether to keep its last value or make a new one. Ready-made: `cache.once`, `oncePerPass`, `oncePerStep`, `oncePerTest`, `forTime`; generators `generate.guid({ digits, letters, dashes, length, upper })`, `timestamp`, `number`, `text`. Definitions answer after everything saved and before the data files; `onDefinitionUse` says cached or fresh.
- `defines(defs, scope)` and `step(title, fn, { defines })`: definitions for one step and its nested steps, worked out only when used, gone when the step ends. A spec's `given` lines (`given "x" is …`) arrive here: the steps module gives them to the next step's `defines`. An async definition (a subflow) is read with the template module's `resolveAsync`.
- `markLoop(scope)` and `setLoopPass(scope, n)`: loops (repeat and `for`) say their pass, which per-pass caching reads.
- `element.ts`: a `NamedElement` is an element kept by a name (`nameElement`) or a save: its type, the words it was found by (its `original`), its value and its parts by name (`text`, and each member of its type), as they were when it was kept. `{{name}}` gives its value, `{{name.label}}` a part, which the steps module's one reader reads off the frame when it is asked for. `thingKept` gives what it is kept as; its `key` is what the steps module finds it again by, and nothing here looks into it. `findNamed` finds one again, itself (`.live`) or by its words (`.query`), falling back with a warning by `useNamedFallback`.
- `written.ts`: a value as it leaves the process (the run's map, a large value's file, a run's starting values, a step kept for the run, the suite's map). One that is more than its text is written with its type, `{ "$type": "date", "$original": "12/10/2026", "$plain": … }`, its plain form with it, so another locale never changes what it means; an element with its parts, which another worker then has with no frame (`writeKept`, `readKept`, `toJson`, `fromJson`). Those keys and no other make a value one of these: any other map is plain data, whatever its keys. `cameAs` says what a value was read as and how it came, for the record. A value that holds itself (a page, a response) is refused by name (`refuseRing`).
