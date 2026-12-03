# data

Values shared per run, worker, test, or step, looked up through layers, highest first: override (`PLAYBLOCKS_OVERRIDE`, `setOverride`), the step and its parents, the test, the run (worker and run), finished named steps, then the files layer. A child step sees its parent's values; a parent never sees a child's.

- The key catalog (`catalog.ts`): any YAML or JSON file in the project is data, keyed by its file name (`users.yaml` gives `users`), wherever it sits; `.call`, `.flow` and `.selectors` suffixes mark the other kinds; a file may set its own `key:`; two files with one key are an error naming both when the key is used. Project files (`package.json`, `tsconfig.json`, ...), `node_modules`, results and dot folders are skipped; `ignoreInCatalog()` adds more.
- Saves keep their history: each save to a top-level name adds an entry (`scope.entries(key)`); a plain read gives the latest.
- `table(rows, { header })` turns rows of cells into records (header along the top or down the side); a blank cell (a hole or `undefined`) leaves the field out, `null` and `''` are values. `longText(text, opts)` is literal by default; references, escapes, line endings, normalization and an encoding (bytes for where the text leaves PlayBlocks) are settings.
- `step(title, fn, { name, id, kind, tags })` and `component(name, { kind, tags }, fn)`: a named step's saved values become reachable by its name once it finishes (a component's name is its address); `onStepMeta` and `onSave` let records keep them.

```ts
import { test, expect, step, component, runData } from 'playblocks';

// globalSetup: runData.set('env', 'qa');  (read-only in workers)
const login = component(
  'Log in',
  async (user: string) => {
    /* steps */
  },
  { box: true },
);

test('x', async ({ data }) => {
  data.set('customer', { name: 'Ava' });
  await step('outer', async () => {
    data.get('customer.name');
  });
});
```

Plain `@playwright/test` code can import `data` and `step` directly; the test scope is found from `test.info()`.
