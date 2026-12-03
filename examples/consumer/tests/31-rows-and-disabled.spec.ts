// Rows switched off and disabled steps (Dan, 2026-12-03, locked): a row stays in its table, marked
// off; row tests list it as skipped and repeats pass it by. Rows to run: PLAYBLOCKS_ROWS="1 3"
// (or playblocks test --rows "1 3") keeps only those rows of every table-driven test.
import { expect } from '@playwright/test';
import { eachRow, pb, repeat, resolve, table, test } from 'playblocks';

const shoppers = table(
  [
    ['name', 'plan'],
    ['Ada', 'gold'],
    ['Bo', 'free'],
    ['Cy', 'gold'],
  ],
  { off: [2] },
);

eachRow(shoppers, 'a row test for {{name}}', async ({ row }) => {
  expect(row.name).not.toBe('Bo');
});

test('a repeat passes a row switched off by', async () => {
  const seen: unknown[] = [];
  await repeat({ forEveryRow: shoppers }, () => {
    seen.push(resolve('{{name}}'));
  });
  expect(seen).toEqual(['Ada', 'Cy']);
  await pb('repeat for any {{shoppers}}: save "{{name}}" as "last" to the test', { with: { shoppers } });
  expect(resolve('{{last}}')).toBe('Cy');
});
