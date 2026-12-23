# data

Values shared per run, worker, test, or step, and the one look-up that reads them.

- **One kind of map** (`map.ts`). The test, a flow with a key, a group with a name, a group, one line and the run each keep what is saved in a `ValueMap`: a name, and its entries, one for each save, oldest first. An entry holds the value and what is known of it: when it was saved, from which step, by which test, how it is masked, and who wrote it where the name is kept per writer. A `Scope` is a place in the chain (its kind, its parent, where its settings come from) with one such map (`scope.map`).
- **Maps with a key** (`keyed.ts`). A step's name, and the key a flow's caller gives its run, is the key of a map of its own, an entry of the root it runs in: the test, or the flow or group with a key around it. `{{checkout.total}}` is the name `total` in it, `{{checkout.total[0]}}` the first of its saves, `{{first.pay.id}}` one in a group inside it, and `{{checkout}}` what the run gave back. What is told of the run stands there too (`tell`: `$status`, `$runs`, `$RETURN`, `$error` and its times). The same name twice is the same map. One name is one thing: a name used for a step and for a value is refused, naming both. A run nobody gave a key has no map: what is told of it is kept beside the root it ran in, by the name of what ran (`toldOf`), and no reference reads it. A question about a run (`runOf`, `runNames`) finds either, by its key or the name of what ran, wherever in the test it ran.
- **The one look-up** (`lookup.ts`, `lookUp`), which `data.get`, a reference and the value panel ask: override (`PLAYBLOCKS_OVERRIDE`, `setOverride`); the maps around the step, the nearest first, out to the test's, with each step's own definitions; the worker's, what the run starts with and the run's map; the project's definitions; the data files. The first that has the name answers, and an index picks among that map's saves alone.
- **Where a save goes** (`place.ts`). A plain save (`data.set`, `save … as "x"`) goes to the nearest root around it, past every group, loop and `if` with no name. `data.step.set`, `data.test.set` and `data.run.set` name the place. A path goes where its first name is: into the map of a step's name (`checkout.total`), or into that part of a saved object. `set`, `insert` and `forget` work on the value a read finds, where it is; one nothing has is made as a plain save makes it. The record of a save says its address (`checkout.total`).

- The key catalog (`catalog.ts`): any YAML or JSON file in the project is data, keyed by its file name (`users.yaml` gives `users`), wherever it sits; `.call` and `.flow` suffixes mark the other kinds; a file may set its own key with `$key`; two files with one key are an error naming both when the key is used. Project files (`package.json`, `tsconfig.json`, ...), `node_modules`, results and dot folders are skipped; `ignoreInCatalog()` adds more.
- `table(rows, { header })` turns rows of cells into records (header along the top or down the side); a blank cell (a hole or `undefined`) leaves the field out, `null` and `''` are values. `longText(text, opts)` is literal by default; references, escapes, line endings, normalization and an encoding (bytes for where the text leaves PlayBlocks) are settings.
- `step(title, fn, { name, id, kind, tags })`: with a name, what is saved in it is kept in a map of its own under that name, and ends with the test (a step run outside any test belongs to the worker); an `id` reads what it saved without changing where it goes (`{{#s7f3k2.id}}`). `onStepMeta`, `onStepRecord` and `onSave` let records keep them; `onStepRun(fn)` is told of each step as it begins, and what `fn` gives is called as it ends.
- `flow(name, { inputs, sets, kind, tags }, fn)` (`flow.ts`): a reusable container step. It declares its `inputs`, one table (`inputs.ts`): each by its name with the kind of value it is, written as a slot of a line writes one (`text`, `number`, `Row`, `red/blue`; `data` takes any), what it is (`help`), and a `default` where it has one. A call fills them by name (`checkout({ size: 'Large' })`, or `run "Checkout" passing "size" set to "Large"` in a sentence); one it does not declare, one left out with no default and a value of another kind each stop the run before its first step. `sets` are named sets of values for them, one of which a call picks.
- **What a flow's steps see**: its inputs, then its own map where its run has a key, then the roots around the call out to the test, then the run, the definitions and the data files; never the groups its caller stands in. What they save goes where its caller's steps save, or into the map under the key the call gives. How one run goes is the call's second argument: `checkout({ size: 'Large' }, { as: 'checkout', isolated: true, set: 'admin', context: true, ownSettings: true })`. In isolation (also the setting `isolated`, which `onFlowCall` asks) it sees nothing the test saved, and what it saves ends with it unless it has a key; with `context` its scope hangs from its caller's own, groups and all. A `page` or a `user` it is given is for its steps; otherwise they use the test's browser in focus and the test's user. A flow with an input of its own called `user` is given that.

```ts
import { test, expect, step, flow, runData } from 'playblocks';

// globalSetup: runData.set('env', 'qa');  (read-only in workers)
const login = flow(
  'Log in',
  { inputs: { name: { kind: 'text' }, remember: { kind: 'data', default: false } }, box: true },
  async ({ name, remember }) => {
    /* steps: {{name}} and {{remember}} are readable here */
  },
);
// await login({ name: 'ava' });
// await login({ name: 'bo' }, { as: 'second' });  what it saves is read as {{second.…}}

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
- `runstore.ts`, the run's map: a file every worker looks at before it reads a name, and reads again only when it was written anew (`stampOf`). Beside the values stand the secrets in them, and the masked texts by their keys, so a worker that reads one masks it and can use it. Where another machine holds it, each read is a request (`syncpost.ts`), kept for a quarter second. `followRunMap` keeps one request open there while a step waits for a value (`op: 'wait'`, answered as the map changes, or after 20 seconds with none): until it says that something changed, what was read stands, so looking again and again asks nothing.
- `written.ts`: a value as it leaves the process (the run's map, a large value's file, a run's starting values, a step kept for the run, the suite's map). A pattern is written with its flags (`$type: regex`). One that is more than its text is written with its type, `{ "$type": "date", "$original": "12/10/2026", "$plain": … }`, its plain form with it, so another locale never changes what it means; an element with its parts, which another worker then has with no frame (`writeKept`, `readKept`, `toJson`, `fromJson`). Those keys and no other make a value one of these: any other map is plain data, whatever its keys. `cameAs` says what a value was read as and how it came, for the record. A value that holds itself (a page, a response) is refused by name (`refuseRing`).
