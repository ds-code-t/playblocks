// What a failed check says of a long value: how it begins and how long it is, and where two that begin the
// same part, never the whole of a reply a test holds against a word.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { currentScope, withScope } from '../data/index.ts';
import { RecordedUiaBackend, WindowsDriver } from '../driver-windows/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';

const WINDOW = join(import.meta.dirname, '..', 'driver-windows', 'fixtures', 'orders.uia.json');
const ROW = '{"id":41}, word ';
const reply = ROW.repeat(20_000);

test('a failed check says how a long value begins and how long it is', async () => {
  const d = await new WindowsDriver(RecordedUiaBackend.fromFile(WINDOW), { app: 'orders.exe' }).attach();
  await withScope('test', 'long values', async () => {
    const saved = {
      reply,
      other: `${reply.slice(0, 9000)}else ${reply.slice(9005)}`,
      ids: Array.from({ length: 5000 }, (_, i) => `n${i}`),
      rows: Array.from({ length: 5000 }, (_, id) => ({ id })),
    };
    for (const [name, value] of Object.entries(saved)) currentScope().set(name, value);
    const said = async (line: string): Promise<string> => {
      const e = await runOnDriver(driverHost(d), line, { timeout: 0 }).then(
        () => assert.fail(line),
        (x: Error) => x,
      );
      assert.ok(e.message.length < 2000, `${line}: ${e.message.length} letters`);
      return e.message;
    };
    const begins = /"(?:\{\\"id\\":41\}, word ?)+…" \(320000 letters\)/.source;
    assert.match(await said('ensure "{{reply}}" is "x"'), new RegExp(`^expected ${begins} to be "x"$`));
    assert.match(
      await said('ensure "{{reply}}" contains "zz"'),
      new RegExp(`^expected ${begins} to contain "zz"`),
    );
    assert.match(
      await said('ensure "{{reply}}" is "{{other}}"'),
      new RegExp(`^expected ${begins} to be ${begins} \\(they differ from letter 9001 on\\)$`),
    );
    assert.match(await said('ensure "{{reply}}" is not "{{reply}}"'), /letters\)$/);
    assert.match(await said('ensure "b" is any of ({{ids}})'), /any of \("n0", .*"n9", … 5000 items\)$/);
    assert.match(await said('ensure {{rows}} is 5'), /^expected \[ \{ "id": 0 \}, .*… \(5000 items\) to be /);
    assert.match(await said('get "{{reply}}" money'), /^"\{\\"id\\":41\}.*…" cannot be read as money/);
    // A short one is said whole.
    assert.match(await said('ensure "Ada" is "Bo"'), /^expected "Ada" to be "Bo"$/);
  });
});
