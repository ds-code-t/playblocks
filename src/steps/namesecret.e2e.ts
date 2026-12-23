// A secret that is a name: a map by card, by account or by address holds it as the name of an entry, and a
// value is told with its names. A test keeps such maps in each way a line and plain code have, sends one
// and is answered with one, and no file of the run holds the key: one the test knew before, one that only a
// later line says is a secret, and one that is a plain word, as PlayBlocks' own names are.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { filesLeft, freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const KEYS = {
  known: 'Quokka-99-wombat-77',
  late: 'Numbat+31+dingo+58',
  'late words': '4929 Walrus 5528 quince',
  'late plain': 'bandicootpepper',
};

const SPEC = (
  url: string,
) => `import { call, data, entity, expect, flow, pb, profile, repeat, step, test } from 'playblocks';
// Put together there from its letters, so that no piece of it stands in a file of the project.
const KEYS = ${JSON.stringify(Object.fromEntries(Object.entries(KEYS).map(([way, key]) => [way, [...key]])))};
flow('Echo', { inputs: { it: { kind: 'data' } } }, async ({ it }) => it);
const T = { timeout: 200 };
for (const [way, letters] of Object.entries(KEYS))
  test(way, async ({ page }) => {
    profile({ timeline: 'dense' });
    const key = letters.join('');
    const keep = () => pb('save "' + key + '" kept secret as "key"');
    if (way === 'known') await keep();
    try {
      const map = { [key]: 1, by: { ['of ' + key]: { [key]: ['a'] } }, rows: [{ [key]: 'x', n: 1 }] };
      data.set('totals', map);
      await pb('log "{{totals}}"');
      await pb('save {{totals}} as "again"');
      await pb('save {{totals.by}} to the run as "kept' + letters.length + '"');
      entity('order', '7', map);
      await step('Pay', async () => map, { name: 'pay' });
      await repeat({ forEveryRow: [map] }, async () => { await pb('log "{{totals.rows}}"'); });
      await pb('run "Echo" passing "it" set to {{totals}}');
      await call({ name: 'sent', method: 'POST', endpoint: '${url}', body: map });
      await pb('log "{{sent.body}}"');
      await page.setContent('<p id=t>Hi</p><button onclick="console.log({ [this.id]: 1 })">Go</button>');
      await page.evaluate((m) => { document.querySelector('button').id = Object.keys(m)[0]; console.log(m); }, map);
      await pb('click the "Go" Button');
      await test.info().attach('map', { body: JSON.stringify(map), contentType: 'application/json' });
      await pb('verify {{totals}} is "x"', T);
      expect.soft(map).toEqual({ by: 2 });
      throw new Error(JSON.stringify(map));
    } finally {
      if (way !== 'known') await keep();
    }
  });
`;

test('no file of a run holds a secret that is the name of an entry', async (t) => {
  // It answers with what it was sent, under the names it has.
  const server = createServer((req, res) => {
    res.setHeader('content-type', 'application/json');
    req.pipe(res);
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const dir = freshProject(t, {
    'playwright.config.ts': `import { defineConfig } from 'playblocks';
export default defineConfig({ workers: 1, reporter: [['playblocks/reporter'],
  ['json', { outputFile: 'own.json' }], ['junit', { outputFile: 'junit.xml' }]] });
`,
    't.spec.ts': SPEC(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`),
  });
  const said = await runTests(dir, {}).then(
    () => 'passed',
    (e: Error) => e.message,
  );
  assert.match(said, /^4 failed, 0 passed/);
  const files = filesLeft(dir);
  const told = files.flatMap(([p, text]) =>
    Object.values(KEYS).flatMap((key) =>
      Array.from({ length: key.length - 4 }, (_, i) => key.slice(i, i + 5)).flatMap((piece) => {
        const at = text.indexOf(piece);
        return at < 0 ? [] : [`${p}: …${text.slice(Math.max(0, at - 80), at + 40)}…`];
      }),
    ),
  );
  assert.deepEqual([...new Set(told)].slice(0, 20), []);
  // The records still say that something was kept under a name, and are read by their own.
  const records = files.filter(([p]) => /record\.json$/.test(p)).map(([, text]) => JSON.parse(text));
  assert.equal(records.length, 4);
  for (const r of records) {
    const saved = r.events.find(
      (e: { type: string; key?: string }) => e.type === 'save' && e.key === 'again',
    );
    assert.deepEqual(saved.value, {
      '******': 1,
      by: { 'of ******': { '******': ['a'] } },
      rows: [{ '******': 'x', n: 1 }],
    });
    assert.ok(r.steps.length > 10 && r.steps.every((s: { title?: string }) => s.title));
    // Each came to its last line.
    assert.match(r.errors.at(-1).msg, /^Error: \{"\*{6}":1,"by":\{"of \*{6}":\{"\*{6}":\["a"\]/);
  }
});
