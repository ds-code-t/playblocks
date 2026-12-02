# data

Values shared per run, worker, test, or step, looked up innermost first (step → test → worker → run). A child step sees its parent's values; a parent never sees a child's.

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
