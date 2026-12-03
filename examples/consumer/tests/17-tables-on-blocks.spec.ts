// Tables on blocks (Dan, 2026-12-03, locked): a block's own table goes into its map (each column
// reads the first row, {{row}}, {{rows}}); repeat for every row; standalone tables with a key,
// readable from any step, where a duplicate key is a hard error. Also "as JSON text" and code
// pages for long text.
import { expect } from '@playwright/test';
import { log, longText, pb, repeat, resolve, table, test } from 'playblocks';

// A standalone keyed table at the top of the file: every test here reads it by key.
table(
  [
    ['name', 'plan'],
    ['Ada', 'Pro'],
    ['Bo', 'Basic'],
  ],
  { key: 'shoppers' },
);

test('a keyed table is read by key or path from any step', async () => {
  expect(resolve('{{shoppers[1].name}}')).toBe('Bo');
  await pb('save "{{shoppers[0].plan}}" as "plan"');
  expect(resolve('{{plan}}')).toBe('Pro');
});

test('a key used twice is a hard error', async () => {
  table([['a'], [1]], { key: 'once' });
  expect(() => table([['a'], [2]], { key: 'once' })).toThrow(/used twice/);
  expect(() => table([['a'], [2]], { key: 'shoppers' })).toThrow(/used twice/);
  // A key a data file already has (data/checkout/buyers.yaml) is a clash too.
  expect(() => table([['a'], [2]], { key: 'buyers' })).toThrow(/this table and a data file/);
});

test("a block's table: its columns read the first row for the steps inside", async () => {
  await pb('navigate to the "Kitchen" Page');
  await log(
    'Fill the form',
    async () => {
      await pb('enter "{{name}}" into the "Full name" Textbox');
      await pb('save "{{rows[1].name}}" as "second"');
    },
    { type: 'container', table: table([['name'], ['Grace'], ['Hopper']]) },
  );
  await pb('ensure the "Full name" Textbox has value "Grace"');
  // A step's own table.
  await pb('save "{{name}} ({{row.plan}})" as "who"', { table: table([['name', 'plan'], ['Cy', 'Pro']]) });
  expect(resolve('{{who}}')).toBe('Cy (Pro)');
});

test('repeat for every row: the block\'s own table or a keyed one', async () => {
  const seen: string[] = [];
  const n = await repeat({ forEveryRow: 'shoppers' }, async () => {
    seen.push(resolve('{{name}} on {{plan}}') as string);
  });
  expect(n).toBe(2);
  expect(seen).toEqual(['Ada on Pro', 'Bo on Basic']);
  const sizes: unknown[] = [];
  await repeat({ forEveryRow: table([['size'], ['S'], ['M'], ['L']]) }, async ({ pass }) => {
    sizes.push(`${pass}:${resolve('{{size}}')}`);
  });
  expect(sizes).toEqual(['1:S', '2:M', '3:L']);
});

test('as JSON text, and long text in a code page', async () => {
  await pb('save "{{ {"item": "Pens", "qty": 2} }}" as "order"');
  expect(resolve('{{$jsonText(order)}}')).toBe('{"item":"Pens","qty":2}');
  expect([...longText('café €', { encoding: 'windows-1252' })]).toEqual([0x63, 0x61, 0x66, 0xe9, 0x20, 0x80]);
  expect(longText('テスト', { encoding: 'shift_jis' }).length).toBe(6);
  expect(() => longText('smile 😀', { encoding: 'windows-1252' })).toThrow(/has no byte in windows-1252/);
});
