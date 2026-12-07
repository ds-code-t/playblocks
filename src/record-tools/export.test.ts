// A single test's export carries the launch pictures it points at (batch 3, G82).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shotsReferenced } from './ops.ts';

test('the pictures a record points at are found in its text files only', () => {
  const files = [
    {
      name: 'record.json',
      data: Buffer.from(
        JSON.stringify({
          attachments: [{ file: '../shots/0123456789ab.png' }, { file: '../shots/ba9876543210.jpg' }],
        }),
      ),
    },
    {
      name: 'log.jsonl',
      data: Buffer.from('{"shot":"shots/0123456789ab.png"}\n{"shot":"shots/aaaaaaaaaaaa.png"}\n'),
    },
    // A picture's own bytes never count as a reference.
    { name: 'attachments/1-x.png', data: Buffer.from('shots/ffffffffffff.png') },
  ];
  assert.deepEqual(shotsReferenced(files), ['0123456789ab.png', 'aaaaaaaaaaaa.png', 'ba9876543210.jpg']);
});
