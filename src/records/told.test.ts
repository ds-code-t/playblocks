import assert from 'node:assert/strict';
import { test } from 'node:test';
import { maskedJson, maskedRecord } from './masked.ts';
import { hashSecret, RUN_KEY, sumOf, ToldSecrets } from './told.ts';

/** Secrets as a worker tells of them: none of their letters. */
const told = (...values: string[]): ToldSecrets => {
  const t = new ToldSecrets();
  t.add(values.map(hashSecret), values.map(sumOf));
  return t;
};

test('a secret told by its hash is found wherever it stands in a text, the longest first', (t) => {
  const had = process.env[RUN_KEY];
  process.env[RUN_KEY] = 'a key of this test';
  t.after(() => {
    if (had === undefined) delete process.env[RUN_KEY];
    else process.env[RUN_KEY] = had;
  });
  const secrets = told('Kv7-abc-qZ', 'Kv7-abc', 'two words', 'é€😀x');
  const said = (text: string) => secrets.replaceIn(text, '*');
  for (const [text, want] of [
    ['Your code is Kv7-abc-qZ.', 'Your code is *.'],
    ['ID-Kv7-abc, pre_Kv7-abc_x €Kv7-abc% “Kv7-abc-qZ”', 'ID-*, pre_*_x €*% “*”'],
    ['Kv7-abcKv7-abc', '**'],
    ['Kv7-abc', '*'],
    ['of two words!', 'of *!'],
    ['é€😀x.', '*.'],
    ['Kv7-ab kv7-abc', 'Kv7-ab kv7-abc'],
    ['', ''],
  ])
    assert.equal(said(text), want);
  assert.ok(secrets.has('Kv7-abc') && !secrets.has('Kv7'));
  // Two hundred of them over a page of the runner's own cost a fraction of a second.
  const many = told(...Array.from({ length: 200 }, (_, i) => `${i}`.padEnd(5 + i, 'xyz')));
  const page = 'the page of a failure, line by line '.repeat(3000);
  const t0 = performance.now();
  assert.equal(many.replaceIn(`${page}7xyzxyzxyzxy.`, '*').slice(-7), 'line *.');
  assert.ok(performance.now() - t0 < 1500, `${performance.now() - t0} ms`);
  // Another run's key tells nothing of them.
  process.env[RUN_KEY] = 'another';
  assert.equal(said('Kv7-abc'), 'Kv7-abc');
});

const mask = (text: string) => text.replaceAll('608', '******');

test('a record loses a secret of a few digits in its words, and keeps what it names things by', () => {
  const kept = {
    id: '20261222-060833-608f/pay-608abcde-r0',
    startedAt: '2026-12-22T06:08:33.608Z',
    at: 1797608608608,
    test: { id: '608bd6d76cc5c86926d1-52985d7ae17dc2e42608' },
    steps: [{ id: 't.spec.ts:608:a608cc1b1c0b', hash: 'a608cc1b1c0b' }],
    events: [
      { type: 'frame', frame: '608add9beaa1', acted: 'n608', name: 'covered by f608n12 at [608,1,2,3]' },
      { type: 'shot', img: 'f3be7b0b5608' },
      { ref: ['frame:608add9beaa1', 'img:f3be7b0b5608'], more: ['log.get r6085/e608 --around 3'] },
    ],
    attachments: [{ file: '../shots/f3be7b0b5608.png' }, { file: 'attachments/2-watch-608bd.ndjson' }],
  };
  assert.deepEqual(maskedRecord(kept, mask), kept);
  assert.deepEqual(
    maskedRecord({ msg: 'pin 608, order n6081', d: ['608'], entity: { id: '608' }, by: { n: 608 } }, mask),
    { msg: 'pin ******, order n6081', d: ['******'], entity: { id: '******' }, by: { n: 608 } },
  );
  // A secret that is written like a pointer is a secret.
  const like = (text: string) => text.replaceAll('n1234567', '******').replaceAll('608add9beaa1', '******');
  assert.deepEqual(maskedRecord({ msg: 'of n1234567, frame:608add9beaa1' }, like), {
    msg: 'of ******, frame:******',
  });
});

test('a JSON file is masked text by text, and stays JSON written as it was', () => {
  const html = '<b data-pb-id=\\"n608\\" data-pb-box=\\"608,1,2,3\\">pin 608</b>';
  const json = `{\n  "dom": 608, "id" : "608", "frame": "608add9beaa1",\n  "big": 12345678901234567890,\n  "html": "${html}", "608": ["a\\n608"]\n}`;
  const want = `{\n  "dom": 608, "id" : "******", "frame": "608add9beaa1",\n  "big": 12345678901234567890,\n  "html": "${html.replace('pin 608', 'pin ******')}", "******": ["a\\n******"]\n}`;
  assert.equal(maskedJson(json, mask), want);
  assert.equal(
    maskedJson(json, (text) => text),
    json,
  );
});
