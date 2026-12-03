// Tables, long text, tests that run once for each row, and suites.
import { expect } from '@playwright/test';
import { eachRow, longText, pb, resolve, table, test } from 'playblocks';

test('a table: a blank cell saves nothing; null and empty text are values @smoke', async () => {
  // The header along the top; the hole after "Bo" is a blank cell.
  const users = table([
    ['name', 'role', 'note'],
    ['Ada', 'admin', null],
    ['Bo', , ''],
  ]);
  expect(users).toEqual([{ name: 'Ada', role: 'admin', note: null }, { name: 'Bo', note: '' }]);
  // The header down the side: each column after the first is one record.
  expect(
    table(
      [
        ['name', 'Ada', 'Bo'],
        ['role', 'admin', 'user'],
      ],
      { header: 'side' },
    ),
  ).toEqual([
    { name: 'Ada', role: 'admin' },
    { name: 'Bo', role: 'user' },
  ]);
  // Saving a table: the normal save rules (a list adds each row; a bare read gives the last).
  await pb('save "{{users}}" as "people"', { with: { users } });
  expect(resolve('{{people.name}}')).toBe('Bo');
  expect(resolve('{{$count(people)}}')).toBe(2);
});

test('long text is literal by default; references, escapes and line endings are settings', async () => {
  const note = longText('Dear {{name}},\nC:\\temp stays as typed.');
  expect(note).toBe('Dear {{name}},\nC:\\temp stays as typed.');
  // It goes into a step as a value for that step only, so nothing in it is read as a reference.
  await pb('save "{{note}}" as "letter"', { with: { note } });
  expect(resolve('{{letter}}')).toContain('{{name}}');
  await pb('save "Ada" as "name"');
  expect(longText('Hi {{name}}\\tthere', { references: true, escapes: true, lineEndings: 'crlf' })).toBe('Hi Ada\tthere');
  // An encoding gives bytes for where the text leaves PlayBlocks (a file, a request body).
  expect([...longText('é', { encoding: 'utf-16le' })]).toEqual([0xe9, 0x00]);
  // The normal compare mode treats the two ways to store é as one.
  await pb(`ensure "${'é'}" equals "${'é'}"`);
});

// Once per row of data/checkout/buyers.yaml: each row is its own test in the report.
eachRow('checkout.buyers', 'buyer {{name}} on the {{plan}} plan', async ({ row }) => {
  expect(['Ada', 'Bo']).toContain(row.name);
  expect(resolve('{{row.plan}}')).toBe(row.plan);
});

// Rows can be a table too; a blank cell leaves the field out.
eachRow(
  [
    ['n', 'twice'],
    [1, 2],
    [3, 6],
  ],
  'doubles {{n}}',
  async ({ row }) => {
    expect(Number(row.n) * 2).toBe(row.twice);
  },
);
