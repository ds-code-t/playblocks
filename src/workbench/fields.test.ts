// Field suggestions (Dan, 2026-12-03, locked at 15:37): the schema's base fields, what the
// step's action returns, and fields seen in past runs with a sample. Records are only read.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { fieldsSuggest } from './ops.ts';

test('a named step suggests its fields from the schema and from past runs', (t) => {
  const dir = tempDir(t, 'pb-fields-');
  writeFileSync(
    join(dir, 'a.spec.ts'),
    `await pb('call the "Get user" Service', { name: 'Get user' });\nawait pb('click the "Save" Button', { name: 'Click Save' });\n`,
  );
  const rec = join(dir, 'playblocks-results', '2026-12-03T10-00', 't1');
  mkdirSync(rec, { recursive: true });
  const record = {
    events: [
      {
        type: 'step-record',
        name: 'Get user',
        record: { $status: 'passed', $RETURN: { status: 200, body: { id: 7, tags: ['a'] } } },
      },
    ],
  };
  writeFileSync(join(rec, 'record.json'), JSON.stringify(record));
  const run = (name: string) =>
    fieldsSuggest.run({ name, file: 'a.spec.ts' }, { cwd: dir } as never) as {
      known: boolean;
      result?: string;
      fields: { path: string; label: string; sample?: string; from: string }[];
    };
  const click = run('Click Save');
  assert.equal(click.known, true);
  assert.equal(click.result, 'the element');
  assert.ok(click.fields.some((f) => f.path === '$error.kind'));
  assert.ok(click.fields.some((f) => f.path === '$RETURN.name' && f.from === 'schema'));
  const user = run('Get user');
  assert.equal(user.result, 'the response');
  const id = user.fields.find((f) => f.path === '$RETURN.body.id');
  assert.deepEqual([id?.from, id?.sample, id?.label], ['run', '7', 'result.body.id']);
  assert.equal(user.fields.find((f) => f.path === '$status')?.sample, '"passed"');
  assert.equal(run('Nobody').known, false);
  // Read only.
  assert.deepEqual(JSON.parse(readFileSync(join(rec, 'record.json'), 'utf8')), record);
});
